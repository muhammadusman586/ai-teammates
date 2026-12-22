import { and, asc, eq, inArray, sql } from "drizzle-orm"

import { db } from "@/db"
import { botMemories, bots } from "@/db/schema"
import { cleanMemory, MEMORY_LIMIT, type MemoryNote } from "@/lib/memory"

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

export class MemoryError extends Error {}

async function lockOwnedBot(tx: Tx, userId: string, botId: string) {
  const [bot] = await tx
    .select({ id: bots.id, name: bots.name })
    .from(bots)
    .where(and(eq(bots.id, botId), eq(bots.userId, userId)))
    .for("update")
  if (!bot) throw new MemoryError("Teammate not found")
  return bot
}

function valid(input: string) {
  const cleaned = cleanMemory(input)
  if ("error" in cleaned) throw new MemoryError(cleaned.error)
  return cleaned.text
}

async function notesOf(tx: Pick<Tx, "select">, botId: string) {
  return tx
    .select({ id: botMemories.id, text: botMemories.text })
    .from(botMemories)
    .where(eq(botMemories.botId, botId))
    .orderBy(asc(botMemories.createdAt), asc(botMemories.id))
}

export async function listMemories(userId: string, botId: string) {
  return db.transaction(async (tx) => {
    await lockOwnedBot(tx, userId, botId)
    return notesOf(tx, botId)
  })
}

export async function memoriesForBots(userId: string, botIds: string[]) {
  const result: Record<string, MemoryNote[]> = {}
  for (const id of botIds) result[id] = []
  if (!botIds.length) return result
  const rows = await db
    .select({
      botId: botMemories.botId,
      id: botMemories.id,
      text: botMemories.text,
    })
    .from(botMemories)
    .innerJoin(bots, eq(bots.id, botMemories.botId))
    .where(and(eq(bots.userId, userId), inArray(bots.id, botIds)))
    .orderBy(asc(botMemories.createdAt), asc(botMemories.id))
  for (const { botId, ...note } of rows) result[botId].push(note)
  return result
}

export async function addMemory(userId: string, botId: string, input: string) {
  const text = valid(input)
  return db.transaction(async (tx) => {
    await lockOwnedBot(tx, userId, botId)
    const [{ count }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(botMemories)
      .where(eq(botMemories.botId, botId))
    if (count >= MEMORY_LIMIT)
      throw new MemoryError(
        `Memory is full (${MEMORY_LIMIT}). Replace or forget a note first.`
      )
    await tx.insert(botMemories).values({ botId, text })
    return notesOf(tx, botId)
  })
}

export async function updateMemory(
  userId: string,
  botId: string,
  id: string,
  input: string
) {
  const text = valid(input)
  return db.transaction(async (tx) => {
    await lockOwnedBot(tx, userId, botId)
    const [row] = await tx
      .update(botMemories)
      .set({ text, updatedAt: new Date() })
      .where(and(eq(botMemories.id, id), eq(botMemories.botId, botId)))
      .returning({ id: botMemories.id })
    if (!row) throw new MemoryError("Note not found")
    return notesOf(tx, botId)
  })
}

export async function forgetMemory(userId: string, botId: string, id: string) {
  return db.transaction(async (tx) => {
    await lockOwnedBot(tx, userId, botId)
    const [row] = await tx
      .delete(botMemories)
      .where(and(eq(botMemories.id, id), eq(botMemories.botId, botId)))
      .returning({ id: botMemories.id })
    if (!row) throw new MemoryError("Note not found")
    return notesOf(tx, botId)
  })
}

export async function clearMemories(userId: string, botId: string) {
  await db.transaction(async (tx) => {
    await lockOwnedBot(tx, userId, botId)
    await tx.delete(botMemories).where(eq(botMemories.botId, botId))
  })
}
