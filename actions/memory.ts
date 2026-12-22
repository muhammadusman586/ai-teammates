"use server"

import { auth } from "@clerk/nextjs/server"

import {
  addMemory,
  clearMemories,
  forgetMemory,
  listMemories,
  MemoryError,
  updateMemory,
} from "@/db/memory"
import type { MemoryNote } from "@/lib/memory"

type Result = { notes: MemoryNote[] } | { error: string }

async function run(task: (userId: string) => Promise<MemoryNote[]>) {
  const { userId } = await auth.protect()
  try {
    return { notes: await task(userId) } satisfies Result
  } catch (error) {
    if (error instanceof MemoryError) return { error: error.message }
    throw error
  }
}

export async function listBotMemories(botId: string): Promise<Result> {
  return run((userId) => listMemories(userId, botId))
}

export async function addBotMemory(
  botId: string,
  text: string
): Promise<Result> {
  return run((userId) => addMemory(userId, botId, text))
}

export async function updateBotMemory(
  botId: string,
  id: string,
  text: string
): Promise<Result> {
  return run((userId) => updateMemory(userId, botId, id, text))
}

export async function deleteBotMemory(
  botId: string,
  id: string
): Promise<Result> {
  return run((userId) => forgetMemory(userId, botId, id))
}

export async function clearBotMemories(botId: string): Promise<Result> {
  return run(async (userId) => {
    await clearMemories(userId, botId)
    return []
  })
}
