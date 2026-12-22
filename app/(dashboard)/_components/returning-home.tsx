import { formatDistanceToNowStrict } from "date-fns"
import { PlusIcon } from "lucide-react"
import Link from "next/link"

import { GroupSuggestion } from "./group-suggestion"
import { BotDialog } from "@/components/bot-dialog"
import { ChatAvatar } from "@/components/chat-avatar"
import { GroupChatAvatar } from "@/components/group-chat-avatar"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { previewText } from "@/lib/preview-text"
import { draftHref, pickStarters } from "@/lib/starters"
import type { getHome } from "../data"

type Home = Awaited<ReturnType<typeof getHome>>

const rise =
  "animate-in fade-in slide-in-from-bottom-1 duration-500 fill-mode-backwards motion-reduce:animate-none"
const row =
  "flex min-h-14 items-center gap-3 rounded-lg px-3 py-2 outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"

export function ReturningHome({ team, recent, hasGroup }: Home) {
  const starters = pickStarters(team)

  return (
    <div className="flex min-h-svh flex-col">
      <PageHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 p-4 md:p-8">
        <div className={`flex items-center justify-between gap-3 ${rise}`}>
          <h1 className="text-xl font-semibold tracking-tight md:text-2xl">
            What needs doing?
          </h1>
          <BotDialog>
            <Button className="min-h-11 shrink-0 md:min-h-8">
              <PlusIcon data-icon="inline-start" />
              New teammate
            </Button>
          </BotDialog>
        </div>

        <section
          aria-label="Your team"
          style={{ animationDelay: "60ms" }}
          className={`-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] md:overflow-visible md:px-0 ${rise}`}
        >
          {team.map((bot) => (
            <Link
              key={bot.id}
              href={`/chats/${bot.chatId}`}
              className="group flex min-h-16 w-40 shrink-0 snap-start items-center gap-3 rounded-xl border bg-card p-3 transition duration-300 outline-none hover:-translate-y-0.5 hover:border-foreground/20 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none md:w-auto"
            >
              <ChatAvatar seed={bot.avatar} className="size-10" />
              <span className="grid min-w-0">
                <span className="truncate font-medium">{bot.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {bot.job}
                </span>
              </span>
            </Link>
          ))}
        </section>

        <div className="grid gap-8 md:grid-cols-2">
          <section
            aria-labelledby="recent-title"
            style={{ animationDelay: "120ms" }}
            className={rise}
          >
            <h2
              id="recent-title"
              className="mb-2 px-3 text-sm font-medium text-muted-foreground"
            >
              Recent chats
            </h2>
            <ul className="flex flex-col">
              {recent.map((chat) => {
                const bots = chat.members.map((m) => m.bot)
                const name = chat.name ?? bots[0]?.name ?? ""
                const preview = previewText(chat.lastMessagePreview ?? "")
                return (
                  <li key={chat.id}>
                    <Link href={`/chats/${chat.id}`} className={row}>
                      <GroupChatAvatar
                        seeds={bots.map((b) => b.avatar)}
                        className="size-9"
                      />
                      <span className="grid min-w-0 flex-1">
                        <span className="truncate text-sm font-medium">
                          {name}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {preview ||
                            (chat.kind === "group"
                              ? bots.length
                                ? "Group chat"
                                : "No teammates left"
                              : bots[0]?.job)}
                        </span>
                      </span>
                      {preview && (
                        <span
                          suppressHydrationWarning
                          className="shrink-0 text-xs text-muted-foreground"
                        >
                          {formatDistanceToNowStrict(chat.lastMessageAt)}
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>

          <section
            aria-labelledby="starters-title"
            style={{ animationDelay: "180ms" }}
            className={rise}
          >
            <h2
              id="starters-title"
              className="mb-2 px-3 text-sm font-medium text-muted-foreground"
            >
              Try one
            </h2>
            <ul className="flex flex-col">
              {starters.map((s) => (
                <li key={s.chatId + s.text}>
                  <Link href={draftHref(s.chatId, s.text)} className={row}>
                    <ChatAvatar seed={s.avatar} className="size-9" />
                    <span className="line-clamp-2 min-w-0 flex-1 text-sm">
                      {s.text.trim()}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {team.length >= 2 && !hasGroup && (
          <div style={{ animationDelay: "240ms" }} className={rise}>
            <GroupSuggestion
              bots={team.map(({ id, name, avatar, job }) => ({
                id,
                name,
                avatar,
                job,
              }))}
            />
          </div>
        )}
      </main>
    </div>
  )
}
