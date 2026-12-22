"use client"

import { useRouter } from "next/navigation"
import { useRef, useState } from "react"

import { createBot } from "@/actions/bot"
import { BotDialog } from "@/components/bot-dialog"
import { ChatAvatar } from "@/components/chat-avatar"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { FIRST_TEAMMATES, once } from "@/lib/starters"

type Preset = (typeof FIRST_TEAMMATES)[number]

export function FirstTeammate() {
  const router = useRouter()
  const [pending, setPending] = useState<string>()
  const [error, setError] = useState<string>()

  const create = useRef(
    once(async (preset: Preset) => {
      setPending(preset.name)
      setError(undefined)
      try {
        const result = await createBot(preset)
        if ("error" in result && result.error) {
          setError(result.error)
          setPending(undefined)
          return
        }
        if ("chatId" in result) router.push(`/chats/${result.chatId}`)
      } catch {
        setError("We couldn’t create your teammate. Try again.")
        setPending(undefined)
      }
    })
  ).current

  return (
    <div className="flex min-h-svh flex-col">
      <PageHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 p-4 pb-16 md:p-8 md:pb-24">
        <h1 className="animate-in text-xl font-semibold tracking-tight duration-500 fade-in slide-in-from-bottom-1 motion-reduce:animate-none md:text-2xl">
          Pick your first teammate
        </h1>
        <div className="grid gap-3 md:grid-cols-3">
          {FIRST_TEAMMATES.map((preset, i) => (
            <button
              key={preset.name}
              type="button"
              disabled={pending !== undefined}
              onClick={() => create(preset)}
              style={{ animationDelay: `${i * 70}ms` }}
              className="group relative flex min-h-16 animate-in items-center gap-3 rounded-xl border bg-card p-4 text-left transition duration-500 fill-mode-backwards outline-none fade-in slide-in-from-bottom-2 hover:-translate-y-0.5 hover:border-foreground/20 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-60 motion-reduce:animate-none motion-reduce:transition-none md:flex-col md:items-start md:gap-4 md:p-5"
            >
              <ChatAvatar
                seed={preset.avatar}
                className="size-12 transition-transform duration-300 group-hover:scale-105 md:size-14"
              />
              <span className="grid min-w-0 gap-0.5">
                <span className="font-medium">{preset.name}</span>
                <span className="text-sm text-muted-foreground">
                  {preset.job}
                </span>
              </span>
              {pending === preset.name && (
                <Spinner className="absolute end-4 top-4 md:end-5 md:top-5" />
              )}
            </button>
          ))}
        </div>
        <div className="flex flex-col items-start gap-3">
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <BotDialog>
            <Button
              variant="outline"
              disabled={pending !== undefined}
              className="min-h-11 md:min-h-8"
            >
              Make your own
            </Button>
          </BotDialog>
        </div>
      </main>
    </div>
  )
}
