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

test("a deleted group member rejects the turn before usage or preview writes", async () => {
  const { chatAgent } = await import("@/trigger/chat")
  const { chatMembers } = await import("@/db/schema")
  const [group] = await db
    .insert(chats)
    .values({ userId: "owner", kind: "group", name: "Group" })
    .returning()
  const members = await db
    .insert(bots)
    .values(
      ["removed", "remaining"].map((id) => ({ ...bot, id, userId: "owner" }))
    )
    .returning()
  await db
    .insert(chatMembers)
    .values(members.map((member) => ({ chatId: group.id, botId: member.id })))
  await db.delete(bots).where(sql`${bots.id} = 'removed'`)
  const agent = mockChatAgent(chatAgent, {
    chatId: group.id,
    clientData: { botId: "removed" },
  })
  try {
    const turn = await agent.sendMessage({
      id: "u",
      role: "user",
      parts: [{ type: "text", text: "hello" }],
    })
    assert.equal(
      turn.chunks.find((chunk) => chunk.type === "error")?.errorText,
      "teammate-unavailable"
    )
    assert.equal(await db.$count(messageUsage), 0)
    assert.equal((await db.query.chats.findFirst())?.lastMessagePreview, null)
  } finally {
    await agent.close()
  }
})

test("only the active chat moves on a prompt and again on a plain text reply", async () => {
  const { updateChatPreview } = await import("@/db/chat-preview")
  const original = await db
    .insert(chats)
    .values(
      ["owner", "owner", "other"].map((userId) => ({
        userId,
        lastMessageAt: new Date(0),
      }))
    )
    .returning()
  const [target] = original
  await updateChatPreview(target.id, {
    id: "user",
    role: "user",
    parts: [{ type: "text", text: " first\n  message " }],
  })
  const read = () =>
    db.query.chats.findMany({
      orderBy: (c, { desc }) => [desc(c.lastMessageAt)],
    })
  const [prompt] = await read()
  assert.ok(prompt.lastMessageAt.getTime() > 0)
  await db
    .update(chats)
    .set({ lastMessageAt: new Date(0) })
    .where(sql`${chats.id} = ${target.id}`)
  assert.equal(prompt.id, target.id)
  assert.equal(prompt.lastMessagePreview, "first message")
  await updateChatPreview(target.id, {
    id: "reply",
    role: "assistant",
    parts: [
      { type: "reasoning", text: "private" },
      { type: "text", text: "**Read** [this](https://example.org)" },
      { type: "text", text: "x".repeat(200) },
    ],
  })
  const [reply, ...others] = await read()
  assert.equal(reply.lastMessagePreview, "Read this " + "x".repeat(110))
  assert.ok(reply.lastMessageAt.getTime() > 0)
  assert.ok(
    others.every(
      (c) => c.lastMessagePreview === null && c.lastMessageAt.getTime() === 0
    )
  )
})

for (const kind of ["direct", "group"] as const) {
  test(`${kind} chat sends bounded web search requests and streams citations`, async (t) => {
    const { searchResponse } = await import("./search-stream")
    const { chatAgent } = await import("@/trigger/chat")
    const { chatMembers } = await import("@/db/schema")
    const [chat] = await db
      .insert(chats)
      .values({ userId: "owner", kind, name: "Test" })
      .returning()
    const ids = kind === "group" ? ["one", "two"] : ["one"]
    await db
      .insert(bots)
      .values(ids.map((id) => ({ ...bot, id, userId: "owner", name: id })))
    await db
      .insert(chatMembers)
      .values(ids.map((botId) => ({ botId, chatId: chat.id })))

    const requests: {
      model: string
      max_tool_calls?: number
      tools: { type: string; name?: string }[]
    }[] = []
    t.mock.method(
      globalThis,
      "fetch",
      async (_url: unknown, options: RequestInit) => {
        requests.push(JSON.parse(String(options.body)))
        if (kind === "group" && requests.length <= 2) {
          return searchResponse(
            3 - requests.length,
            requests.length === 1 ? "two" : "one"
          )
        }
        return searchResponse(kind === "direct" ? 1 : 0)
      }
    )
    process.env.OPENAI_API_KEY = "offline"
    const agent = mockChatAgent(chatAgent, {
      chatId: chat.id,
      clientData: { botId: "one" },
    })
    try {
      const turn = await agent.sendMessage({
        id: "u",
        role: "user",
        parts: [{ type: "text", text: "News?" }],
      })
      assert.deepEqual(
        turn.chunks.filter((c) => c.type === "error"),
        []
      )
      assert.deepEqual(
        requests.map((req) => req.max_tool_calls),
        kind === "direct" ? [3] : [3, 1, undefined]
      )
      assert.deepEqual(
        requests.map((req) =>
          req.tools.some((tool) => tool.type === "web_search")
        ),
        kind === "direct" ? [true] : [true, true, false]
      )
      assert.ok(
        requests.every(
          (req) =>
            req.model === "gpt-6.1-sol" &&
            req.tools.some((tool) => tool.name === "handoff") ===
              (kind === "group")
        )
      )
      assert.ok(
        turn.chunks.some(
          (c) => c.type === "source-url" && c.url === "https://example.org/news"
        )
      )
      assert.ok(
        turn.chunks.some(
          (c) => c.type === "text-end" && c.citations?.length === 1
        )
      )
    } finally {
      delete process.env.OPENAI_API_KEY
      await agent.close()
    }
  })
}
