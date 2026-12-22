import { MonitorIcon } from "lucide-react"
import Link from "next/link"

import { BotDialog } from "@/components/bot-dialog"
import { GroupChatAvatar } from "@/components/group-chat-avatar"
import { GroupChatSettings } from "@/components/group-chat-settings"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import type { BotListItem } from "@/queries/bot"
import type { Chat } from "@/queries/chats"

export function ChatHeader({
  chat,
  desktopOpen,
  bots = [],
}: {
  chat: Chat
  desktopOpen: boolean
  bots?: BotListItem[]
}) {
  const bot = chat.members[0]?.bot

  return (
    <PageHeader>
      {chat.kind === "group" ? (
        <h1 className="min-w-0 flex-1">
          <GroupChatSettings
            chatId={chat.id}
            name={chat.name ?? ""}
            seeds={chat.members.map((m) => m.bot.avatar)}
            botIds={chat.members.map((m) => m.bot.id)}
            bots={bots}
          />
        </h1>
      ) : (
        bot && (
          <h1 className="min-w-0 flex-1">
            <BotDialog bot={bot}>
              <Button variant="ghost" size="sm" className="-ms-2 max-w-full">
                <GroupChatAvatar seeds={[bot.avatar]} className="size-5" />
                <span className="truncate">{bot.name}</span>
              </Button>
            </BotDialog>
          </h1>
        )
      )}
      {/* Each bot has its own computer, so a group has no single desktop to show */}
      {chat.kind === "direct" && (
        <Button
          variant={desktopOpen ? "secondary" : "ghost"}
          size="icon-sm"
          aria-label={desktopOpen ? "Hide desktop" : "Show desktop"}
          className="shrink-0"
          nativeButton={false}
          render={
            <Link
              href={
                desktopOpen
                  ? `/chats/${chat.id}`
                  : `/chats/${chat.id}?desktop=1`
              }
              scroll={false}
            />
          }
        >
          <MonitorIcon />
        </Button>
      )}
    </PageHeader>
  )
}
