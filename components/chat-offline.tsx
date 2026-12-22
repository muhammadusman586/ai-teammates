"use client"

import { useEffect, useState } from "react"

import { chatRunState } from "@/actions/chat"
import { type RunWait, watchRunWait } from "@/components/chat-wait"

export function useRunWait(chatId: string, waiting: boolean) {
  const [wait, setWait] = useState<RunWait>(null)
  useEffect(() => {
    if (!waiting) return
    const stop = watchRunWait(() => chatRunState({ chatId }), setWait)
    return () => {
      stop()
      setWait(null)
    }
  }, [chatId, waiting])
  return waiting ? wait : null
}
