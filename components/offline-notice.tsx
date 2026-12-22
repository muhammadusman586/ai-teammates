"use client"

import type { RunWait } from "@/components/chat-wait"
import { Button } from "@/components/ui/button"

export function OfflineNotice({
  wait,
  onRetry,
}: {
  wait: RunWait
  onRetry: () => void
}) {
  if (!wait) return null
  return (
    <div
      role="status"
      className="flex animate-in flex-wrap items-center gap-3 text-sm text-muted-foreground duration-500 fade-in motion-reduce:animate-none"
    >
      <p className="flex items-start gap-2">
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-muted-foreground/50" />
        {wait === "offline"
          ? "Your teammates are offline right now. Your message is saved and they’ll answer when they’re back."
          : wait === "stalled"
            ? "Your teammates haven’t responded for a while. They may be offline."
            : "Your teammates were offline for too long to pick this up."}
      </p>
      {wait !== "offline" && (
        <Button
          size="sm"
          variant="outline"
          className="max-md:h-11 max-md:px-4"
          onClick={onRetry}
        >
          Retry
        </Button>
      )}
    </div>
  )
}
