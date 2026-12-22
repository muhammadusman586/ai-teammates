import "server-only"

import { auth } from "@clerk/nextjs/server"

import { db } from "@/db"

export async function getHome() {
  const { userId } = await auth.protect()

  const found = await db.query.chats.findMany({
    where: (chats, { eq }) => eq(chats.userId, userId),
    orderBy: (chats, { desc }) => [desc(chats.lastMessageAt)],
    columns: {
      id: true,
      kind: true,
      name: true,
      lastMessagePreview: true,
      lastMessageAt: true,
    },
    with: {
      members: {
        orderBy: (members, { asc }) => [asc(members.joinedAt)],
        columns: {},
        with: {
          bot: { columns: { id: true, name: true, avatar: true, job: true } },
        },
      },
    },
  })

  const chats = found.filter((chat) => chat.members.length > 0)

  const team = chats.flatMap((chat) => {
    const bot = chat.kind === "direct" ? chat.members[0]?.bot : undefined
    return bot ? [{ ...bot, chatId: chat.id }] : []
  })

  return {
    team,
    recent: chats.slice(0, 5),
    hasGroup: chats.some((chat) => chat.kind === "group"),
  }
}
