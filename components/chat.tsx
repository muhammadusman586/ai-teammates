"use client"

import { useChat } from "@ai-sdk/react"
import {
  useLoadTranscript,
  useTriggerChatTransport,
} from "@trigger.dev/sdk/chat/react"
import { isToolUIPart, type UIMessage } from "ai"
import { ForwardIcon } from "lucide-react"
import { useState } from "react"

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
import { ChatAvatar } from "@/components/chat-avatar"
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
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
  type ToolPart,
} from "@/components/ai-elements/tool"
import type { BotListItem } from "@/queries/bot"
import type { chatAgent, ChatUiMessage } from "@/trigger/chat"

export function Chat({
  chatId,
  bots,
}: {
  chatId: string
  // The group's bots to pick from; empty for a direct chat
  bots: BotListItem[]
}) {
  const transport = useTriggerChatTransport<typeof chatAgent>({
    task: "chat",
    accessToken: ({ chatId }) => mintChatAccessToken(chatId),
    startSession: ({ chatId }) => startChatSession({ chatId }),
  })
  const { messages, isLoading } = useLoadTranscript(chatId, loadTranscript, {
    transport,
  })

  // useChat takes its initial messages once, so mount it only after the transcript loads
  if (isLoading) return null
  return (
    <ChatView
      chatId={chatId}
      initialMessages={messages}
      transport={transport}
      bots={bots}
    />
  )
}

function ChatView({
  chatId,
  initialMessages,
  transport,
  bots,
}: {
  chatId: string
  initialMessages: UIMessage[]
  transport: ReturnType<typeof useTriggerChatTransport>
  bots: BotListItem[]
}) {
  const [input, setInput] = useState("")
  const [botId, setBotId] = useState(bots[0]?.id)
  const { messages, sendMessage, status, stop, error, regenerate } =
    useChat<ChatUiMessage>({
      id: chatId,
      messages: initialMessages as ChatUiMessage[],
      transport,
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
  const prompt =
    error && messages.findLast((message) => message.role === "user")

  function retry() {
    if (!prompt || busy) return
    const options = { metadata: prompt.metadata }
    if (last?.role === "assistant") return regenerate(options)
    return sendMessage({ ...prompt, messageId: prompt.id }, options)
  }

  const handleSubmit = (message: PromptInputMessage) => {
    if (busy || !message.text.trim()) return
    // The turn's metadata tells the agent who answers; the message's own is saved with it for the badge
    sendMessage(
      { text: message.text, metadata: { botId } },
      { metadata: { botId } }
    )
    setInput("")
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Conversation>
        <ConversationContent className="mx-auto w-full max-w-3xl">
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
                  {message.parts.map((part, i) => {
                    if (part.type === "text")
                      return (
                        <MessageResponse key={i}>{part.text}</MessageResponse>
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
                    if (part.type === "tool-handoff")
                      // A failed handoff only tells the model to answer itself, so it shows nothing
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
                    if (isToolUIPart(part))
                      return (
                        <ToolCall
                          key={i}
                          part={part}
                          active={busy && message === last}
                        />
                      )
                    return null
                  })}
                </MessageContent>
              </Message>
            )
          })}
          {thinking && (
            <p
              role="status"
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <Spinner className="size-3.5" /> Thinking…
            </p>
          )}
          {error && (
            <div role="alert" className="flex items-center gap-3 text-sm">
              {replyError(error)}
              {prompt && (
                <Button size="sm" variant="outline" onClick={retry}>
                  Retry
                </Button>
              )}
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      <div className="mx-auto w-full max-w-3xl p-4 pt-0">
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputTextarea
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
              onStop={stop}
              disabled={!input.trim() && !busy}
              className="ms-auto"
            />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  )
}

function replyError(error: Error) {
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

function ToolCall({ part, active }: { part: ToolPart; active: boolean }) {
  if (
    !active &&
    (part.state === "input-streaming" || part.state === "input-available")
  ) {
    return <p className="text-xs text-muted-foreground">Stopped</p>
  }
  // Screenshots are base64 blobs: viewScreen is for the model only, and showScreen renders as an image
  const isScreenshot =
    part.type === "tool-viewScreen" || part.type === "tool-showScreen"

  return (
    <Tool>
      {part.type === "dynamic-tool" ? (
        <ToolHeader
          type={part.type}
          state={part.state}
          toolName={part.toolName}
        />
      ) : (
        <ToolHeader type={part.type} state={part.state} />
      )}
      <ToolContent>
        <ToolInput input={part.input} />
        <ToolOutput
          output={isScreenshot ? undefined : part.output}
          errorText={part.errorText}
        />
      </ToolContent>
    </Tool>
  )
}
