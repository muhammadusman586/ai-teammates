"use client"

import { UsersIcon } from "lucide-react"
import { useState } from "react"

import { GroupChatDialog } from "@/components/group-chat-dialog"
import { Button } from "@/components/ui/button"
import type { BotListItem } from "@/queries/bot"

export function GroupSuggestion({ bots }: { bots: BotListItem[] }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <div className="flex min-h-14 items-center gap-3 rounded-xl border border-dashed p-3 ps-4">
        <UsersIcon className="size-4 shrink-0 text-muted-foreground" />
        <p className="min-w-0 flex-1 text-sm">Get them working together</p>
        <Button
          variant="outline"
          className="min-h-11 shrink-0 md:min-h-8"
          onClick={() => setOpen(true)}
        >
          New group chat
        </Button>
      </div>
      <GroupChatDialog bots={bots} open={open} onOpenChange={setOpen} />
    </>
  )
}
