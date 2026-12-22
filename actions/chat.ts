"use server"

import { auth } from "@clerk/nextjs/server"
import { auth as triggerAuth, runs } from "@trigger.dev/sdk"
import { chat, defaultStorage } from "@trigger.dev/sdk/ai"
import { and, eq } from "drizzle-orm"
import { refresh, revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import type { z } from "zod"

import { runProbe } from "@/components/chat-wait"
import { db } from "@/db"
import { createGroup, deleteGroup, updateGroup } from "@/db/groups"
import { chats, insertGroupChatSchema } from "@/db/schema"
import type { chatAgent } from "@/trigger/chat"

// chatId comes from the browser: signed in is not the same as owning this chat
async function assertChatOwner(chatId: string) {
  const { userId } = await auth.protect()
  const chat = await db.query.chats.findFirst({
    where: and(eq(chats.id, chatId), eq(chats.userId, userId)),
    columns: { id: true },
  })
  if (!chat) throw new Error("Chat not found")
}

const start = chat.createStartSessionAction<typeof chatAgent>("chat", {
  triggerConfig: { ttl: "1d" },
})
const load = chat.createLoadTranscriptAction(defaultStorage)

// Only chatId is taken from the client, so it can't set trigger config, metadata or tags
export async function startChatSession({ chatId }: { chatId: string }) {
  await assertChatOwner(chatId)
  return start({ chatId })
}

export async function mintChatAccessToken(chatId: string) {
  await assertChatOwner(chatId)
  return chatToken(chatId)
}

export async function chatRunState({ chatId }: { chatId: string }) {
  await assertChatOwner(chatId)
  const page = await runs.list({ tag: `chat:${chatId}`, limit: 1 })
  return runProbe(page.data[0])
}

export async function abandonChatRun({ chatId }: { chatId: string }) {
  await assertChatOwner(chatId)
  const page = await runs.list({ tag: `chat:${chatId}`, limit: 1 })
  const run = page.data[0]
  if (run && !run.isCompleted) await runs.cancel(run.id)
}

function chatToken(chatId: string) {
  return triggerAuth.createPublicToken({
    scopes: { read: { sessions: chatId }, write: { sessions: chatId } },
    expirationTime: "1h",
  })
}

export async function loadTranscript(
  { chatId }: { chatId: string },
  pending = false
) {
  await assertChatOwner(chatId)
  const [transcript, token] = await Promise.all([
    load({ chatId }),
    pending ? chatToken(chatId).catch(() => undefined) : undefined,
  ])
  return { transcript, token }
}

export async function createGroupChat(
  input: z.input<typeof insertGroupChatSchema>
) {
  const { userId } = await auth.protect()
  const chatId = await createGroup(userId, insertGroupChatSchema.parse(input))

  refresh()
  return { chatId }
}

export async function updateGroupChat(
  chatId: string,
  input: z.input<typeof insertGroupChatSchema>
) {
  const { userId } = await auth.protect()
  await updateGroup(userId, chatId, insertGroupChatSchema.parse(input))

  refresh()
}

export async function deleteGroupChat(chatId: string) {
  const { userId } = await auth.protect()
  await deleteGroup(userId, chatId)

  revalidatePath("/", "layout")
  redirect("/")
}
