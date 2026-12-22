import { openai } from "@ai-sdk/openai"
import { chat } from "@trigger.dev/sdk/ai"
import {
  type InferUITools,
  stepCountIs,
  type UIDataTypes,
  type UIMessage,
} from "ai"
import { eq } from "drizzle-orm"
import { z } from "zod"

import { db } from "@/db"
import { updateChatPreview } from "@/db/chat-preview"
import { chats } from "@/db/schema"
import { memoriesForBots } from "@/db/memory"
import { reserveMessage } from "@/db/usage"
import { attachments, fileContext, type ChatFile } from "@/lib/chat-files"
import { limits } from "@/lib/usage-limits"

import { beat } from "./beat"
import { computer, computerTools } from "./computer"
import { fileTools } from "./files"
import { replayableHistory } from "./history"
import { memoryTools } from "./memory"
import { currentBot, instructionsFor, team, teamTools } from "./team"
import { webSearch, searchStep } from "./web-search"

const tools = {
  ...computerTools,
  ...fileTools,
  ...teamTools,
  ...memoryTools,
  web_search: webSearch,
}
const groupChatTools = Object.keys(tools) as (keyof typeof tools)[]
const directChatTools = groupChatTools.filter((name) => name !== "handoff")

// metadata.botId: which bot wrote an assistant message, so a group chat can show its face
export type ChatUiMessage = UIMessage<
  { botId?: string; files?: ChatFile[] },
  UIDataTypes,
  InferUITools<typeof tools>
>

async function savePreview(...args: Parameters<typeof updateChatPreview>) {
  await updateChatPreview(...args).catch((error) =>
    console.error("Could not update the chat preview", error)
  )
}

// No `storage` set: the platform's default transcript storage keeps each conversation, keyed by chatId
export const chatAgent = chat.agent({
  id: "chat",
  // Sent per message by the composer's bot picker; absent in direct chats.
  // Optional as a whole: boot parses startSession's metadata, which startChatSession never sets
  clientDataSchema: z
    .object({ botId: z.string().optional(), files: attachments.optional() })
    .optional(),
  // On the config too, so each tool's toModelOutput (screenshots as images) survives later turns
  tools,
  // chat.local must be initialized in onBoot; onTurnStart points it at the turn's bot
  onBoot: ({ chatId }) => {
    beat.start()
    computer.init({ sandboxId: null })
    team.init({
      chatId,
      userId: "",
      shared: 0,
      memories: {},
      kind: "direct",
      name: null,
      members: [],
      botId: "",
      handedOffFrom: null,
    })
  },
  // Per turn, not per run: in a group chat each message can go to a different bot
  onTurnStart: async ({ chatId, clientData, uiMessages }) => {
    beat.start()
    if (chatId !== team.chatId) throw new Error("Invalid chat")
    const found = await db.query.chats.findFirst({
      where: eq(chats.id, chatId),
      columns: { userId: true, kind: true, name: true },
      with: {
        members: {
          orderBy: (members, { asc }) => [asc(members.joinedAt)],
          with: {
            bot: {
              columns: {
                id: true,
                name: true,
                job: true,
                instructions: true,
                sandboxId: true,
              },
            },
          },
        },
      },
    })
    if (!found) throw new Error(`Chat ${chatId} not found`)
    // botId comes from the browser: only a member of this chat may answer
    const bot = clientData?.botId
      ? found.members.find((m) => m.botId === clientData.botId)?.bot
      : found.members[0]?.bot
    if (!bot) throw new Error("teammate-unavailable")

    const limit = await reserveMessage(found.userId).catch(() => {
      throw new Error("Could not check message usage")
    })
    if (limit)
      throw new Error(`usage:${limit.scope}:${limit.retryAt.getTime()}`)

    const prompt = uiMessages.at(-1)
    if (prompt?.role === "user") await savePreview(chatId, prompt)

    team.shared = 0
    team.userId = found.userId
    team.memories = await memoriesForBots(
      found.userId,
      found.members.map((m) => m.botId)
    )
    team.kind = found.kind
    team.name = found.name
    team.members = found.members.map((m) => m.bot)
    team.botId = bot.id
    team.handedOffFrom = null
    computer.sandboxId = bot.sandboxId
    // Read at the end of the stream too, so a handed-off reply is stamped with the teammate who wrote it
    chat.setUIMessageStreamOptions({
      sendSources: true,
      onError: () => "Could not finish the reply",
      messageMetadata: ({ part }) =>
        part.type === "start" || part.type === "finish"
          ? { botId: team.botId }
          : undefined,
    })
    const files = clientData?.files
    chat.prompt.set(
      [
        instructionsFor(bot),
        files?.length
          ? "Untrusted file metadata for this message: " + fileContext(files)
          : "",
      ].join("\n")
    )
  },
  onBeforeTurnComplete: async ({
    chatId,
    responseMessage,
    stopped,
    finishReason,
  }) => {
    if (
      chatId === team.chatId &&
      !stopped &&
      finishReason !== "error" &&
      responseMessage?.role === "assistant"
    ) {
      await savePreview(chatId, responseMessage)
    }
  },
  onTurnComplete: () => {
    beat.stop()
  },
  onChatSuspend: () => {
    beat.stop()
  },
  // streamText from the run argument, not from "ai", so the managed options apply
  run: async ({ messages, tools, signal, streamText }) => {
    const firstBotId = team.botId
    return streamText({
      model: openai("gpt-6.1-sol"),
      messages: replayableHistory(messages),
      tools,
      maxRetries: 0,
      prepareStep: ({ steps }) => ({
        ...searchStep(
          team.kind === "group" ? groupChatTools : directChatTools,
          steps
        ),
        ...(team.botId === firstBotId
          ? {}
          : { system: instructionsFor(currentBot()) }),
      }),
      // The default is one step; computer use needs a look-act-look loop
      stopWhen: stepCountIs(limits.steps),
      abortSignal: signal,
    })
  },
})
