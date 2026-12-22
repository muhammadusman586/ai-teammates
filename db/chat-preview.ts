import type { UIMessage } from "ai"
import { eq, sql } from "drizzle-orm"

import { db } from "@/db"
import { chats } from "@/db/schema"
import { previewText } from "@/lib/preview-text"

export async function updateChatPreview(chatId: string, message: UIMessage) {
  const text = previewText(
    message.parts
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n\n")
  )

  const preview = Array.from(text).slice(0, 120).join("")
  await db
    .update(chats)
    .set({
      lastMessagePreview:
        preview || (message.role === "assistant" ? "Replied" : "Message"),
      lastMessageAt: sql`now()`,
    })
    .where(eq(chats.id, chatId))
}
