"use client"

import { useEffect, useState } from "react"

import { BotDialog } from "@/components/bot-dialog"
import type { Teammate } from "@/lib/starters"

export function HireTeammate({ teammate }: { teammate?: Teammate }) {
  const [chosen] = useState(teammate)
  const [open, setOpen] = useState(chosen !== undefined)

  useEffect(() => {
    if (chosen) window.history.replaceState(null, "", "/")
  }, [chosen])

  if (!chosen) return null
  return <BotDialog teammate={chosen} open={open} onOpenChange={setOpen} />
}
