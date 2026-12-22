import assert from "node:assert/strict"
import { after, before, beforeEach, test } from "node:test"
import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

const base = process.env.USAGE_TEST_DATABASE_URL
assert.ok(
  base && /^postgresql:\/\/\w+@127\.0\.0\.1:\d+\/usage_test$/.test(base)
)
const dbName = `groups_test_${process.pid}`
const url = base.replace(/\/usage_test$/, `/${dbName}`)
process.env.DATABASE_URL = url
process.env.DAYTONA_API_KEY = "offline"

const admin = new Pool({ connectionString: base })
await admin.query(`create database ${dbName}`)

const { db } = await import("@/db")
const schema = await import("@/db/schema")
const { createGroup, deleteGroup, updateGroup } = await import("@/db/groups")
const { bots, chatMembers, chats, insertGroupChatSchema } = schema

before(async () => {
  const { pushSchema } = await import("drizzle-kit/api")
  const result = await pushSchema(schema, drizzle({ client: db.$client }))
  await result.apply()
})
beforeEach(async () => {
  await db.delete(chats)
  await db.delete(bots)
})
after(async () => {
  await db.$client.end()
  await admin.query(`drop database ${dbName}`)
  await admin.end()
})

async function makeBots(userId: string, count: number) {
  const rows = await db
    .insert(bots)
    .values(
      Array.from({ length: count }, (_, i) => ({
        userId,
        name: `${userId}-${i}`,
        job: "Tester",
      }))
    )
    .returning({ id: bots.id })
  return rows.map((row) => row.id)
}

async function memberIds(chatId: string) {
  const rows = await db.query.chatMembers.findMany({
    where: (m, { eq }) => eq(m.chatId, chatId),
  })
  return rows.map((row) => row.botId).sort()
}

test("the schema needs two different teammates and a name", () => {
  const ok = { name: " Team ", botIds: ["a", "b"] }
  assert.equal(insertGroupChatSchema.parse(ok).name, "Team")
  assert.equal(
    insertGroupChatSchema.safeParse({ ...ok, botIds: ["a"] }).success,
    false
  )
  assert.equal(
    insertGroupChatSchema.safeParse({ ...ok, botIds: ["a", "a"] }).success,
    false
  )
  assert.equal(
    insertGroupChatSchema.safeParse({ ...ok, name: "  " }).success,
    false
  )
})

test("create rejects duplicate ids, other users' teammates and fewer than two", async () => {
  const [a, b] = await makeBots("owner", 2)
  const [other] = await makeBots("stranger", 1)

  await assert.rejects(
    createGroup("owner", { name: "G", botIds: [a, a] }),
    /Duplicate/
  )
  await assert.rejects(
    createGroup("owner", { name: "G", botIds: [a, other] }),
    /not found/
  )
  await assert.rejects(
    createGroup("owner", { name: "G", botIds: [a] }),
    /at least two/
  )
  assert.equal(await db.$count(chats), 0)

  const chatId = await createGroup("owner", { name: "G", botIds: [a, b] })
  assert.deepEqual(await memberIds(chatId), [a, b].sort())
})

test("update renames, adds and removes teammates", async () => {
  const [a, b, c] = await makeBots("owner", 3)
  const chatId = await createGroup("owner", { name: "Old", botIds: [a, b] })

  await updateGroup("owner", chatId, { name: "New", botIds: [b, c] })

  assert.deepEqual(await memberIds(chatId), [b, c].sort())
  const chat = await db.query.chats.findFirst({
    where: (t, { eq }) => eq(t.id, chatId),
  })
  assert.equal(chat?.name, "New")
})

test("update keeps at least two teammates and rejects duplicates", async () => {
  const [a, b, c] = await makeBots("owner", 3)
  const chatId = await createGroup("owner", { name: "G", botIds: [a, b] })

  await assert.rejects(
    updateGroup("owner", chatId, { name: "G", botIds: [a] }),
    /at least two/
  )
  await assert.rejects(
    updateGroup("owner", chatId, { name: "G", botIds: [a, a, c] }),
    /Duplicate/
  )
  await assert.rejects(
    updateGroup("owner", chatId, { name: "G", botIds: [] }),
    /at least two/
  )
  assert.deepEqual(await memberIds(chatId), [a, b].sort())
})

test("update and delete only work for the owner", async () => {
  const [a, b] = await makeBots("owner", 2)
  const [x, y] = await makeBots("stranger", 2)
  const chatId = await createGroup("owner", { name: "Mine", botIds: [a, b] })

  await assert.rejects(
    updateGroup("stranger", chatId, { name: "Taken", botIds: [x, y] }),
    /Group not found/
  )
  await assert.rejects(
    updateGroup("owner", chatId, { name: "Mine", botIds: [a, x] }),
    /not found/
  )
  await assert.rejects(deleteGroup("stranger", chatId), /Group not found/)

  const chat = await db.query.chats.findFirst({
    where: (t, { eq }) => eq(t.id, chatId),
  })
  assert.equal(chat?.name, "Mine")
  assert.deepEqual(await memberIds(chatId), [a, b].sort())

  await deleteGroup("owner", chatId)
  assert.equal(await db.$count(chats), 0)
  assert.equal(await db.$count(chatMembers), 0)
  assert.equal(await db.$count(bots), 4)
})

test("direct chats cannot be edited or deleted as groups", async () => {
  const [a, b] = await makeBots("owner", 2)
  const [direct] = await db
    .insert(chats)
    .values({ userId: "owner", kind: "direct" })
    .returning({ id: chats.id })
  await db.insert(chatMembers).values({ chatId: direct.id, botId: a })

  await assert.rejects(
    updateGroup("owner", direct.id, { name: "X", botIds: [a, b] }),
    /Group not found/
  )
  await assert.rejects(deleteGroup("owner", direct.id), /Group not found/)
  assert.equal(await db.$count(chats), 1)
})

test("a group whose teammates are deleted stays and can still be deleted", async () => {
  const [a, b] = await makeBots("owner", 2)
  const chatId = await createGroup("owner", { name: "G", botIds: [a, b] })

  await db.delete(bots)

  const chat = await db.query.chats.findFirst({
    where: (t, { eq }) => eq(t.id, chatId),
    with: { members: true },
  })
  assert.equal(chat?.members.length, 0)

  await deleteGroup("owner", chatId)
  assert.equal(await db.$count(chats), 0)
})
