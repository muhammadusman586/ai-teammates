"use client"

import { ChatAvatar } from "@/components/chat-avatar"
import { examplesFor } from "@/lib/starters"

export type Teammate = { name: string; avatar: string; job: string }

export function ChatEmpty({
  teammate,
  onPick,
}: {
  teammate: Teammate
  onPick: (text: string) => void
}) {
  return (
    <div className="mt-[6svh] flex animate-in flex-col items-center gap-6 duration-500 fade-in slide-in-from-bottom-2 motion-reduce:animate-none">
      <div className="flex flex-col items-center gap-2 text-center">
        <ChatAvatar seed={teammate.avatar} className="size-16" />
        <h2 className="text-lg font-medium">{teammate.name}</h2>
        <p className="text-sm text-muted-foreground">{teammate.job}</p>
      </div>
      <div className="flex w-full max-w-md flex-col gap-2">
        {examplesFor(teammate.job).map((text) => (
          <button
            key={text}
            type="button"
            onClick={() => {
              onPick(text)
              document
                .querySelector<HTMLTextAreaElement>("form textarea")
                ?.focus()
            }}
            className="min-h-11 rounded-lg border px-3 py-2 text-left text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {text.trim()}
          </button>
        ))}
      </div>
    </div>
  )
}
