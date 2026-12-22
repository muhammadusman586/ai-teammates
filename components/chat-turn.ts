import type { TriggerChatTransport } from "@trigger.dev/sdk/chat"
import type { UIMessage } from "ai"

function key(chatId: string) {
  return `chat:pending:${chatId}`
}

export function rememberTurn(
  chatId: string,
  state: ReturnType<TriggerChatTransport["getSession"]> | null
) {
  try {
    if (state?.isStreaming && state.activeInputSeq !== undefined) {
      sessionStorage.setItem(key(chatId), String(state.activeInputSeq))
    } else if (!state || state.isStreaming === false) {
      sessionStorage.removeItem(key(chatId))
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
    return
  }
  if (seq === undefined && transcript.messages.at(-1)?.role !== "user") return
  transport.setSession(chatId, {
    publicAccessToken: await mintToken(chatId),
    activeInputSeq: seq,
    isStreaming: seq === undefined ? undefined : true,
  })
}

export function createTurnGuard() {
  let sending = false
  return async (send: () => Promise<void>) => {
    if (sending) return
    sending = true
    try {
      await send()
    } finally {
      sending = false
    }
  }
}
