import { auth } from "@clerk/nextjs/server"

import { connectComputer, handleFiles } from "@/lib/chat-files-handler"

export const maxDuration = 60

type Context = RouteContext<"/api/chats/[chatId]/files">

async function transfer(request: Request, context: Context) {
  const { userId } = await auth.protect()
  const { chatId } = await context.params
  return handleFiles(userId, chatId, request, connectComputer)
}

export { transfer as GET, transfer as POST }
