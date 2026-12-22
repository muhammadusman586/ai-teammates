"use client"

import { useChat } from "@ai-sdk/react"
import {
  useLoadTranscript,
  useTriggerChatTransport,
} from "@trigger.dev/sdk/chat/react"
import { isToolUIPart } from "ai"
import { ForwardIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"

import {
  loadTranscript,
  mintChatAccessToken,
  startChatSession,
} from "@/actions/chat"
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation"
import {
  createTurnGuard,
  hasPendingTurn,
  type PendingPrompt,
  rememberTurn,
  restoreTurn,
} from "@/components/chat-turn"
import { useRunWait } from "@/components/chat-offline"
import { OfflineNotice } from "@/components/offline-notice"
import { isChatMember } from "@/queries/chat-member"
import { ChatAvatar } from "@/components/chat-avatar"
import { ChatEmpty, type Teammate } from "@/components/chat-empty"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Image } from "@/components/ai-elements/image"
import {
  Message,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message"
import {
  PromptInput,
  PromptInputFooter,
  type PromptInputMessage,
  PromptInputSelect,
  PromptInputSelectContent,
  PromptInputSelectItem,
  PromptInputSelectTrigger,
  PromptInputSelectValue,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input"
import { isMemoryTool, MemoryNote } from "@/components/chat-memory"
import { ChatSources, citedText } from "@/components/chat-sources"
import { ChatSteps } from "@/components/chat-steps"
import type { BotListItem } from "@/queries/bot"
import type { chatAgent, ChatUiMessage } from "@/trigger/chat"

export function Chat({
  chatId,
  bots,
  teammate,
  draft,
  locked,
}: {
  chatId: string
  teammate?: Teammate
  draft?: string
  locked?: string
  // The group's bots to pick from; empty for a direct chat
  bots: BotListItem[]
}) {
  const pending = useRef<PendingPrompt | undefined>(undefined)
  const resuming = useRef(false)
  const transport = useTriggerChatTransport<typeof chatAgent>({
    task: "chat",
    onSessionChange: (id, state) => rememberTurn(id, state, pending.current),
    accessToken: ({ chatId }) => mintChatAccessToken(chatId),
    startSession: ({ chatId }) => startChatSession({ chatId }),
  })
  const {
    messages: initialMessages,
    isLoading,
    error: loadError,
  } = useLoadTranscript(
    chatId,
    async (params) => {
      const { transcript, token } = await loadTranscript(
        params,
        hasPendingTurn(params.chatId)
      )
      const messages = await restoreTurn(
        transport,
        params.chatId,
        transcript,
        async (id) => token ?? mintChatAccessToken(id)
      )
      resuming.current = Boolean(transport.getSession(params.chatId))
      return { ...transcript, messages }
    },
    { transport }
  )

  const [input, setInput] = useState(draft ?? "")
  const router = useRouter()
  const [selected, setBotId] = useState(bots[0]?.id)
  const botId = bots.find((bot) => bot.id === selected)?.id ?? bots[0]?.id
  const [sendError, setSendError] = useState("")
  const [checking, setChecking] = useState(false)
  const [sendOnce] = useState(createTurnGuard)
  const { messages, sendMessage, status, stop, error, regenerate } =
    useChat<ChatUiMessage>({
      id: isLoading ? undefined : chatId,
      messages: initialMessages as ChatUiMessage[],
      transport,
      resume: !isLoading && !loadError,
      onFinish: ({ isDisconnect }) => {
        pending.current = undefined
        if (!isDisconnect) rememberTurn(chatId, null)
        resuming.current = false
        router.refresh()
      },
    })

  const busy = status === "submitted" || status === "streaming"
  const last = messages.at(-1)
  const thinking =
    busy &&
    (last?.role !== "assistant" ||
      !last.parts.some(
        (part) =>
          (part.type === "text" && part.text.trim()) ||
          (part.type === "tool-handoff"
            ? part.state === "output-available"
            : isToolUIPart(part))
      ))
  const wait = useRunWait(chatId, thinking)
  const prompt =
    error &&
    error.message !== "teammate-unavailable" &&
    messages.findLast((message) => message.role === "user")

  function retry() {
    if (!prompt || busy) return
    const options = { metadata: prompt.metadata }
    return sendOnce(() =>
      last?.role === "assistant"
        ? regenerate(options)
        : sendMessage({ ...prompt, messageId: prompt.id }, options)
    )
  }

  function resend() {
    const user = messages.findLast((message) => message.role === "user")
    if (!user) return
    rememberTurn(chatId, null)
    return sendOnce(async () => {
      await stop()
      pending.current = {
        id: user.id,
        text: user.parts
          .filter((part) => part.type === "text")
          .map((part) => part.text)
          .join("\n"),
        botId: user.metadata?.botId,
      }
      await sendMessage(
        { ...user, messageId: user.id },
        { metadata: user.metadata }
      )
    }, stop)
  }

  async function handleSubmit(message: PromptInputMessage) {
    if (isLoading || loadError || busy || !message.text.trim()) return
    return sendOnce(async () => {
      setSendError("")
      try {
        if (selected && !botId) {
          setSendError("There are no teammates left in this chat.")
          return
        }
        if (botId) {
          setChecking(true)
          if (!(await isChatMember(chatId, botId))) {
            setSendError(unavailable)
            router.refresh()
            return
          }
        }
        setChecking(false)
        setInput((current) => (current === message.text ? "" : current))
        const url = new URL(window.location.href)
        if (url.searchParams.has("draft")) {
          url.searchParams.delete("draft")
          window.history.replaceState(null, "", url)
        }
        const id = crypto.randomUUID()
        pending.current = { id, text: message.text, botId }
        await sendMessage(
          {
            id,
            role: "user",
            parts: [{ type: "text", text: message.text }],
            metadata: { botId },
          },
          { metadata: { botId } }
        )
      } catch {
        setSendError("Couldn’t send your message. Please try again.")
      } finally {
        setChecking(false)
      }
    })
  }

  function stopReply() {
    pending.current = undefined
    rememberTurn(chatId, null)
    if (resuming.current) {
      void transport.stopGeneration(chatId).then((sent) => {
        if (!sent) void stop()
      })
    } else {
      void stop()
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Conversation>
        <ConversationContent className="mx-auto w-full max-w-3xl">
          {isLoading && (
            <p
              role="status"
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <Spinner className="size-3.5" /> Loading messages…
            </p>
          )}
          {loadError && (
            <p role="alert" className="text-sm">
              Couldn’t load this chat. Please reload.
            </p>
          )}
          {!isLoading && !loadError && messages.length === 0 && teammate && (
            <ChatEmpty teammate={teammate} onPick={setInput} />
          )}
          {messages.map((message) => {
            // Only group chats pass bots, so direct chats keep the plain layout
            const bot = bots.find((b) => b.id === message.metadata?.botId)
            const isReply = bot && message.role === "assistant"

            return (
              <Message
                from={message.role}
                key={message.id}
                className={isReply ? "flex-row items-start gap-3" : undefined}
              >
                {isReply && <ChatAvatar seed={bot.avatar} className="size-6" />}
                <MessageContent>
                  {bot && message.role === "user" && (
                    // Which bot this prompt was sent to
                    <Badge variant="outline" className="ps-0.5">
                      <ChatAvatar seed={bot.avatar} className="size-4" />
                      {bot.name}
                    </Badge>
                  )}
                  {message.role === "assistant" && (
                    <ChatSteps
                      parts={message.parts}
                      active={busy && message === last}
                    />
                  )}
                  {message.parts.map((part, i) => {
                    if (part.type === "text")
                      return (
                        <MessageResponse key={i}>
                          {citedText(part)}
                        </MessageResponse>
                      )
                    if (
                      part.type === "tool-showScreen" &&
                      part.state === "output-available"
                    )
                      return (
                        <Image
                          key={i}
                          {...part.output}
                          uint8Array={new Uint8Array()}
                          alt="Screenshot of the bot's screen"
                        />
                      )
                    if (isMemoryTool(part))
                      return <MemoryNote key={i} part={part} />
                    if (part.type === "tool-handoff")
                      return (
                        part.state === "output-available" && (
                          <p
                            key={i}
                            className="flex items-center gap-1.5 text-xs text-muted-foreground"
                          >
                            <ForwardIcon className="size-3.5 shrink-0" />
                            {part.output.from} handed off to {part.output.to}:{" "}
                            {part.output.reason}
                          </p>
                        )
                      )
                    return null
                  })}
                  {message.role === "assistant" && (
                    <ChatSources parts={message.parts} />
                  )}
                </MessageContent>
              </Message>
            )
          })}
          <OfflineNotice wait={wait} onRetry={resend} />
          {thinking && !wait && (
            <p
              role="status"
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <Spinner className="size-3.5" /> Thinking…
            </p>
          )}
          {sendError && (
            <p role="alert" className="text-sm">
              {sendError}
            </p>
          )}
          {!sendError && error && (
            <div role="alert" className="flex items-center gap-3 text-sm">
              {replyError(error)}
              {prompt && (
                <Button
                  size="sm"
                  variant="outline"
                  className="max-md:h-11 max-md:px-4"
                  onClick={retry}
                >
                  Retry
                </Button>
              )}
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      <div className="mx-auto w-full max-w-3xl p-4 pt-0">
        {locked && (
          <p role="status" className="mb-2 text-sm text-muted-foreground">
            {locked}
          </p>
        )}
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputTextarea
            disabled={Boolean(locked)}
            value={input}
            onChange={(e) => setInput(e.currentTarget.value)}
          />
          <PromptInputFooter>
            {bots.length > 0 && (
              <PromptInputTools>
                <PromptInputSelect
                  value={botId}
                  onValueChange={(value) =>
                    typeof value === "string" && setBotId(value)
                  }
                >
                  <PromptInputSelectTrigger aria-label="Bot to talk to">
                    <PromptInputSelectValue className="items-center gap-1.5">
                      {(id: string) => (
                        <BotOption bot={bots.find((b) => b.id === id)} />
                      )}
                    </PromptInputSelectValue>
                  </PromptInputSelectTrigger>
                  <PromptInputSelectContent>
                    {bots.map((bot) => (
                      <PromptInputSelectItem key={bot.id} value={bot.id}>
                        <BotOption bot={bot} />
                      </PromptInputSelectItem>
                    ))}
                  </PromptInputSelectContent>
                </PromptInputSelect>
              </PromptInputTools>
            )}
            <PromptInputSubmit
              status={status === "error" ? "ready" : status}
              onStop={stopReply}
              disabled={
                Boolean(locked) ||
                isLoading ||
                !!loadError ||
                checking ||
                (!input.trim() && !busy)
              }
              className="ms-auto"
            />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  )
}

const unavailable =
  "That teammate is no longer in this chat. Choose another teammate."

function replyError(error: Error) {
  if (error.message === "teammate-unavailable") return unavailable
  const match = /^usage:(app|user):(\d{13})$/.exec(error.message)
  if (!match) return "We couldn’t finish the reply. Please try again."
  const reason =
    match[1] === "app"
      ? "The app has reached its daily message limit."
      : "You’ve reached your message limit for the last 24 hours."
  const reset = new Date(Number(match[2]) + (match[1] === "user" ? 1000 : 0))
  return `${reason} Try again at ${reset.toLocaleString()}.`
}

function BotOption({ bot }: { bot?: BotListItem }) {
  if (!bot) return null
  return (
    <>
      <ChatAvatar seed={bot.avatar} className="size-4" />
      {bot.name}
    </>
  )
}
