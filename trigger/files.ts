import { tool } from "ai"
import { z } from "zod"

import { limits } from "@/lib/usage-limits"
import { shareFile, TransferError } from "@/lib/sandbox-files"

import { getSandbox } from "./computer"
import { team } from "./team"

export const fileTools = {
  shareFile: tool({
    description:
      "Share a file from /tmp/teammate-outbox as a download in this chat. Give the filename only.",
    inputSchema: z.object({ name: z.string() }),
    execute: async ({ name }) => {
      if (team.shared >= limits.files)
        throw new Error("File limit reached for this reply.")
      team.shared++
      const botId = team.botId
      try {
        const file = await shareFile(await getSandbox(), name)
        return { ...file, botId }
      } catch (error) {
        team.shared--
        throw new Error(
          error instanceof TransferError
            ? error.message
            : "Could not share this file."
        )
      }
    },
  }),
}
