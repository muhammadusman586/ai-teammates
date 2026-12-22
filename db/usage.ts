import { DaytonaNotFoundError } from "@daytona/sdk"
import { eq, sql } from "drizzle-orm"
import type { z } from "zod"

import { db } from "@/db"
import {
  bots,
  chatMembers,
  chats,
  type insertBotSchema,
  messageUsage,
} from "@/db/schema"
import { limits } from "@/lib/usage-limits"

export async function reserveMessage(userId: string) {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended('message_usage', 0))`
    )
    const time = messageUsage.createdAt
    const midnight = sql`date_trunc('day', statement_timestamp(), 'UTC')`
    const [{ userReset, appReset }] = await tx
      .select({
        userReset: sql<Date | null>`
          (array_agg(${time} order by ${time} desc)
            filter (where ${messageUsage.userId} = ${userId}))[${limits.userMessages}]
            + interval '24 hours'`.mapWith(time),
        appReset: sql<Date | null>`
          case when count(*) filter (where ${time} >= ${midnight}) >= ${limits.appMessages}
          then ${midnight} + interval '24 hours' end`.mapWith(time),
      })
      .from(messageUsage)
      .where(sql`${time} > statement_timestamp() - interval '24 hours'`)

    if (appReset && (!userReset || appReset >= userReset))
      return { scope: "app", retryAt: appReset }
    if (userReset) return { scope: "user", retryAt: userReset }

    await tx
      .insert(messageUsage)
      .values({ userId, createdAt: sql`statement_timestamp()` })
    return null
  })
}

type Sandbox = { id: string; delete(): Promise<void> }

export async function createBotWithSandbox(
  userId: string,
  values: z.output<typeof insertBotSchema>,
  provider: {
    create(params: { name: string }): Promise<Sandbox>
    get(name: string): Promise<Sandbox>
  }
) {
  let name: string | undefined
  let sandbox: Sandbox | undefined
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('bots'), hashtext(${userId}))`
      )
      if ((await tx.$count(bots, eq(bots.userId, userId))) >= limits.bots)
        return {
          error: `You’ve reached the limit of ${limits.bots} bots. Delete a bot to create another.`,
        }

      name = `bot-${crypto.randomUUID()}`
      sandbox = await provider.create({ name })
      const [bot] = await tx
        .insert(bots)
        .values({ ...values, userId, sandboxId: sandbox.id })
        .returning({ id: bots.id })
      const [chat] = await tx
        .insert(chats)
        .values({ userId, kind: "direct" })
        .returning({ id: chats.id })
      await tx.insert(chatMembers).values({ chatId: chat.id, botId: bot.id })
      return { botId: bot.id, chatId: chat.id }
    })
  } catch (error) {
    if (name) {
      try {
        await (sandbox ?? (await provider.get(name))).delete()
      } catch (cleanupError) {
        if (!(cleanupError instanceof DaytonaNotFoundError)) throw cleanupError
      }
    }
    throw error
  }
}
