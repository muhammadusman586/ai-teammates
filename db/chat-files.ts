import { and, eq } from "drizzle-orm"

import { db } from "@/db"
import { bots, chatMembers, chats } from "@/db/schema"

export async function fileComputer(
  userId: string,
  chatId: string,
  botId: string | null
) {
  const [owned] = await db
    .select({ sandboxId: bots.sandboxId, botId: bots.id })
    .from(chats)
    .innerJoin(chatMembers, eq(chatMembers.chatId, chats.id))
    .innerJoin(bots, eq(bots.id, chatMembers.botId))
    .where(
      and(
        eq(chats.id, chatId),
        eq(chats.userId, userId),
        eq(bots.userId, userId),
        botId === null ? eq(chats.kind, "direct") : eq(bots.id, botId)
      )
    )
  return owned
}
