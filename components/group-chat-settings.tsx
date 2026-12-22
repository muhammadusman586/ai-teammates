"use client"

import { useState } from "react"

import { GroupChatAvatar } from "@/components/group-chat-avatar"
import { GroupChatDialog } from "@/components/group-chat-dialog"
import { Button } from "@/components/ui/button"
import type { BotListItem } from "@/queries/bot"

export function GroupChatSettings({
  chatId,
  name,
  seeds,
  botIds,
  bots,
}: {
  chatId: string
  name: string
  seeds: string[]
  botIds: string[]
  bots: BotListItem[]
}) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="-ms-2 max-w-full"
        aria-label={`Edit group ${name}`}
        onClick={() => setOpen(true)}
      >
        <GroupChatAvatar seeds={seeds} className="size-5" />
        <span className="truncate">{name}</span>
      </Button>
      <GroupChatDialog
        bots={bots}
        group={{ id: chatId, name, botIds }}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  )
}
