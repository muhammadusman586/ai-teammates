import assert from "node:assert/strict"
import { after, beforeEach, test } from "node:test"
import { mockChatAgent } from "@trigger.dev/sdk/ai/test"
import { sql } from "drizzle-orm"

const url = process.env.USAGE_TEST_DATABASE_URL
assert.ok(url && /^postgresql:\/\/\w+@127\.0\.0\.1:\d+\/usage_test$/.test(url))
process.env.DATABASE_URL = url
process.env.DAYTONA_API_KEY = "offline"
delete process.env.OPENAI_API_KEY

const { db } = await import("@/db")
const { bots, chats, messageUsage } = await import("@/db/schema")
const { createBotWithSandbox, reserveMessage } = await import("@/db/usage")
const { limits } = await import("@/lib/usage-limits")

beforeEach(async () => {
  await db.delete(messageUsage)
  await db.delete(chats)
  await db.delete(bots)
})
after(() => db.$client.end())

const bot = { name: "Test", job: "Test", instructions: null }
function sandboxes() {
  const active = new Set<string>()
  const get = async (id: string) => ({
    id,
    async delete() {
      assert.ok(active.delete(id))
    },
  })
  return {
    active,
    get,
    async create({ name }: { name: string }) {
      active.add(name)
      return get(name)
    },
  }
}

test("parallel creates provision only admitted bots per owner", async () => {
  const provider = sandboxes()
  const create = () => createBotWithSandbox("owner", bot, provider)
  const results = await Promise.all(Array.from({ length: 20 }, create))
  assert.equal(results.filter((r) => r.error).length, 20 - limits.bots)
  assert.equal(provider.active.size, limits.bots)
  assert.equal(await db.$count(bots), limits.bots)
  assert.equal(await db.$count(chats), limits.bots)
  assert.ok((await createBotWithSandbox("other", bot, provider)).botId)
})

test("a failed write or a timeout after allocation cleans up the sandbox", async () => {
  const provider = sandboxes()
  await assert.rejects(
    createBotWithSandbox("owner", { ...bot, job: "bad\0" }, provider)
  )
  assert.equal(provider.active.size, 0)
  await assert.rejects(
    createBotWithSandbox("owner", bot, {
      ...provider,
      async create(params) {
        await provider.create(params)
        throw new Error("timeout")
      },
    }),
    /timeout/
  )
  assert.equal(provider.active.size, 0)
  assert.equal(await db.$count(bots), 0)
})

test("parallel turns share the owner's rolling quota across chats", async () => {
  const results = await Promise.all(
    Array.from({ length: 60 }, () => reserveMessage("owner"))
  )
  assert.equal(
    results.filter((r) => r?.scope === "user").length,
    60 - limits.userMessages
  )
  assert.equal(await db.$count(messageUsage), limits.userMessages)
  assert.equal(await reserveMessage("other"), null)
  const [oldest] = await db
    .select()
    .from(messageUsage)
    .orderBy(messageUsage.createdAt)
    .limit(1)
  const denied = await reserveMessage("owner")
  assert.equal(
    denied?.retryAt.getTime(),
    oldest.createdAt.getTime() + 86_400_000
  )
  await db
    .update(messageUsage)
    .set({ createdAt: sql`now() - interval '24 hours'` })
  assert.equal(await reserveMessage("owner"), null)
})

test("parallel users share the UTC daily cap", async () => {
  const results = await Promise.all(
    Array.from({ length: 360 }, (_, i) => reserveMessage(String(i)))
  )
  assert.equal(
    results.filter((r) => r?.scope === "app").length,
    360 - limits.appMessages
  )
  assert.equal(await db.$count(messageUsage), limits.appMessages)
  const denied = await reserveMessage("other")
  assert.equal(denied?.retryAt.toISOString().slice(11), "00:00:00.000Z")
  await db.update(messageUsage).set({
    createdAt: sql`date_trunc('day', now(), 'UTC') - interval '1 second'`,
  })
  assert.equal(await reserveMessage("other"), null)
})

test("the agent rejects direct sends and regenerations before model output", async () => {
  const { chatAgent } = await import("@/trigger/chat")
  const { chatId } = await createBotWithSandbox("owner", bot, sandboxes())
  assert.ok(chatId)
  await db.insert(messageUsage).values(
    Array.from({ length: limits.userMessages }, () => ({
      userId: "owner",
      createdAt: new Date(),
    }))
  )
  const agent = mockChatAgent(chatAgent, { chatId })
  try {
    const first = await agent.sendMessage({
      id: "u1",
      role: "user",
      parts: [{ type: "text", text: "hello" }],
    })
    for (const turn of [first, await agent.sendRegenerate()]) {
      const error = turn.chunks.find((chunk) => chunk.type === "error")
      assert.match(error?.errorText ?? "", /^usage:user:\d{13}$/)
    }
    assert.equal(await db.$count(messageUsage), limits.userMessages)
  } finally {
    await agent.close()
  }
})
