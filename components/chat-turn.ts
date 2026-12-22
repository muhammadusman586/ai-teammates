import type { TriggerChatTransport } from "@trigger.dev/sdk/chat"
import type { UIMessage } from "ai"
import type { ChatFile } from "@/lib/chat-files"

function key(chatId: string) {
  return `chat:pending:${chatId}`
}

export type PendingPrompt = {
  id: string
  text: string
  botId?: string
  files?: ChatFile[]
}

export function resendPrompt<
  T extends UIMessage<{ botId?: string; files?: ChatFile[] } | undefined>,
>(user: T) {
  const pending: PendingPrompt = {
    id: user.id,
    text: user.parts
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n"),
    botId: user.metadata?.botId,
    files: user.metadata?.files,
  }
  return {
    pending,
    message: { ...user, messageId: user.id },
    options: { metadata: user.metadata },
  }
}

export function savedReply<T extends UIMessage>(current: T[], saved: T[]) {
  const at = current.findLastIndex((message) => message.role === "user")
  const answered = current
    .slice(at + 1)
    .some((message) => message.parts.some((part) => part.type !== "step-start"))
  if (at < 0 || answered) return current
  const from = saved.findIndex((message) => message.id === current[at].id)
  return from >= 0 && saved.slice(from + 1).some((m) => m.role === "assistant")
    ? saved
    : current
}

function promptKey(chatId: string) {
  return `${key(chatId)}:prompt`
}

export function hasPendingTurn(chatId: string) {
  try {
    return sessionStorage.getItem(key(chatId)) !== null
  } catch {
    return false
  }
}

function restorePrompt(chatId: string, messages: UIMessage[]) {
  try {
    const raw = sessionStorage.getItem(promptKey(chatId))
    if (!raw) return messages
    const prompt = JSON.parse(raw)
    if (
      typeof prompt?.id !== "string" ||
      typeof prompt.text !== "string" ||
      messages.some((message) => message.id === prompt.id)
    ) {
      sessionStorage.removeItem(promptKey(chatId))
      return messages
    }
    const user: UIMessage = {
      id: prompt.id,
      role: "user",
      metadata: {
        botId: prompt.botId,
        ...(prompt.files && { files: prompt.files }),
      },
      parts: [{ type: "text", text: prompt.text }],
    }
    return [...messages, user]
  } catch {
    return messages
  }
}

export function rememberTurn(
  chatId: string,
  state: ReturnType<TriggerChatTransport["getSession"]> | null,
  prompt?: PendingPrompt
) {
  try {
    if (state?.isStreaming && state.activeInputSeq !== undefined) {
      const seq = String(state.activeInputSeq)
      if (sessionStorage.getItem(key(chatId)) !== seq) {
        sessionStorage.removeItem(promptKey(chatId))
        sessionStorage.setItem(key(chatId), seq)
        if (prompt)
          sessionStorage.setItem(promptKey(chatId), JSON.stringify(prompt))
      }
    } else if (!state || state.isStreaming === false) {
      sessionStorage.removeItem(key(chatId))
      sessionStorage.removeItem(promptKey(chatId))
    }
  } catch {}
}

export async function restoreTurn(
  transport: TriggerChatTransport,
  chatId: string,
  transcript: { messages: UIMessage[]; cursors?: { lastInEventId?: string } },
  mintToken: (id: string) => Promise<string>
) {
  let pending: string | null = null
  try {
    pending = sessionStorage.getItem(key(chatId))
  } catch {}
  const seq = pending === null ? undefined : Number(pending)
  if (seq !== undefined && Number(transcript.cursors?.lastInEventId) >= seq) {
    rememberTurn(chatId, null)
    return transcript.messages
  }
  if (seq === undefined && transcript.messages.at(-1)?.role !== "user")
    return transcript.messages
  transport.setSession(chatId, {
    publicAccessToken: await mintToken(chatId),
    activeInputSeq: seq,
    isStreaming: seq === undefined ? undefined : true,
  })
  return seq === undefined
    ? transcript.messages
    : restorePrompt(chatId, transcript.messages)
}

export function createTurnGuard() {
  let current: Promise<void> | undefined
  let replacing = false
  return async (send: () => Promise<void>, interrupt?: () => Promise<void>) => {
    const stuck = current
    if (replacing || (stuck && !interrupt)) return
    if (stuck && interrupt) {
      replacing = true
      try {
        await interrupt()
        await stuck.catch(() => {})
      } finally {
        replacing = false
      }
    }
    const turn = send()
    current = turn
    try {
      await turn
    } finally {
      if (current === turn) current = undefined
    }
  }
}
