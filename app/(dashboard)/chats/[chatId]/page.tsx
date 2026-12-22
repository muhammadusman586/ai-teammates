import { ArrowLeftIcon } from "lucide-react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { BotDesktop } from "@/components/bot-desktop"
import { Chat } from "@/components/chat"
import { ChatHeader } from "@/components/chat-header"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import { Skeleton } from "@/components/ui/skeleton"
import { getDesktopUrl } from "@/lib/daytona"
import { readDraft } from "@/lib/starters"
import { getBots } from "@/queries/bot"
import { getChat } from "@/queries/chats"

export default async function Page(props: PageProps<"/chats/[chatId]">) {
  const { chatId } = await props.params
  const chat = await getChat(chatId)
  if (!chat) notFound()
  const query = await props.searchParams
  const desktopOpen = chat.kind === "direct" && query.desktop === "1"
  const bot = chat.members[0]?.bot
  const allBots = chat.kind === "group" ? await getBots() : []

  return (
    // style, not h-svh: the group sets an inline height of 100%, which beats the class and lets the page grow
    <ResizablePanelGroup
      style={{ height: "100svh" }}
      className={desktopOpen ? "max-md:[&>#chat]:hidden!" : undefined}
    >
      <ResizablePanel id="chat" minSize="30%" className="flex flex-col">
        <ChatHeader chat={chat} desktopOpen={desktopOpen} bots={allBots} />
        <Chat
          key={chatId}
          chatId={chatId}
          draft={readDraft(query.draft)}
          teammate={
            chat.kind === "direct" && bot
              ? { name: bot.name, avatar: bot.avatar, job: bot.job }
              : undefined
          }
          // Only groups pick who answers; a direct chat always gets its one bot
          bots={
            chat.kind === "group"
              ? chat.members.map(({ bot: { id, name, avatar, job } }) => ({
                  id,
                  name,
                  avatar,
                  job,
                }))
              : []
          }
          locked={
            chat.kind === "group" && !chat.members.length
              ? "Everyone in this group was deleted. Add teammates from the group name above, or delete the group."
              : undefined
          }
        />
      </ResizablePanel>
      {desktopOpen && (
        <>
          <ResizableHandle className="max-md:hidden" />
          <ResizablePanel
            id="desktop"
            defaultSize="50%"
            minSize="20%"
            className="max-md:flex max-md:flex-col"
          >
            <PageHeader className="md:hidden">
              <Button
                variant="ghost"
                size="sm"
                className="-ms-2"
                nativeButton={false}
                render={<Link href={`/chats/${chatId}`} scroll={false} />}
              >
                <ArrowLeftIcon data-icon="inline-start" />
                Back to chat
              </Button>
            </PageHeader>
            {bot?.sandboxId && (
              // Waking a stopped sandbox takes a while, so the chat doesn't wait on it
              <Suspense
                fallback={<Skeleton className="m-4 mt-15 aspect-4/3" />}
              >
                <BotDesktop
                  name={bot.name}
                  url={getDesktopUrl(bot.sandboxId)}
                />
              </Suspense>
            )}
          </ResizablePanel>
        </>
      )}
    </ResizablePanelGroup>
  )
}
