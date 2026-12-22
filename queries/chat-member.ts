"use server"

import { auth } from "@clerk/nextjs/server"
import { and, eq } from "drizzle-orm"

import { db } from "@/db"
import { chatMembers, chats } from "@/db/schema"

export async function isChatMember(chatId: string, botId: string) {
  const { userId } = await auth.protect()
  const [member] = await db
    .select({ botId: chatMembers.botId })
    .from(chatMembers)
    .innerJoin(chats, eq(chats.id, chatMembers.chatId))
    .where(
      and(
        eq(chats.userId, userId),
        eq(chats.id, chatId),
        eq(chatMembers.botId, botId)
      )
    )
  return Boolean(member)
}
