import { and, eq, inArray } from "drizzle-orm"
import type { z } from "zod"

import { db } from "@/db"
import {
  bots,
  chatMembers,
  chats,
  type insertGroupChatSchema,
} from "@/db/schema"

type GroupValues = z.output<typeof insertGroupChatSchema>

async function ownedBotIds(
  tx: Pick<typeof db, "select">,
  userId: string,
  botIds: string[]
) {
  if (new Set(botIds).size !== botIds.length)
    throw new Error("Duplicate teammate")
  const owned = await tx
    .select({ id: bots.id })
    .from(bots)
    .where(and(eq(bots.userId, userId), inArray(bots.id, botIds)))
  if (owned.length !== botIds.length) throw new Error("Teammate not found")
  return owned.map((bot) => bot.id)
}

export async function createGroup(
  userId: string,
  { name, botIds }: GroupValues
) {
  return db.transaction(async (tx) => {
    const ids = await ownedBotIds(tx, userId, botIds)
    if (ids.length < 2) throw new Error("A group needs at least two teammates")
    const [chat] = await tx
      .insert(chats)
      .values({ userId, kind: "group", name })
      .returning({ id: chats.id })
    await tx
      .insert(chatMembers)
      .values(ids.map((botId) => ({ chatId: chat.id, botId })))
    return chat.id
  })
}

export async function updateGroup(
  userId: string,
  chatId: string,
  { name, botIds }: GroupValues
) {
  await db.transaction(async (tx) => {
    const [group] = await tx
      .select({ id: chats.id })
      .from(chats)
      .where(
        and(
          eq(chats.id, chatId),
          eq(chats.userId, userId),
          eq(chats.kind, "group")
        )
      )
      .for("update")
    if (!group) throw new Error("Group not found")

    const ids = await ownedBotIds(tx, userId, botIds)
    if (ids.length < 2) throw new Error("A group needs at least two teammates")

    await tx.update(chats).set({ name }).where(eq(chats.id, chatId))

    const current = await tx
      .select({ botId: chatMembers.botId })
      .from(chatMembers)
      .where(eq(chatMembers.chatId, chatId))
    const kept = new Set(current.map((m) => m.botId))
    const removed = current
      .map((m) => m.botId)
      .filter((id) => !ids.includes(id))
    const added = ids.filter((id) => !kept.has(id))

    if (removed.length)
      await tx
        .delete(chatMembers)
        .where(
          and(
            eq(chatMembers.chatId, chatId),
            inArray(chatMembers.botId, removed)
          )
        )
    if (added.length)
      await tx
        .insert(chatMembers)
        .values(added.map((botId) => ({ chatId, botId })))
  })
}

export async function deleteGroup(userId: string, chatId: string) {
  const [group] = await db
    .delete(chats)
    .where(
      and(
        eq(chats.id, chatId),
        eq(chats.userId, userId),
        eq(chats.kind, "group")
      )
    )
    .returning({ id: chats.id })
  if (!group) throw new Error("Group not found")
}
