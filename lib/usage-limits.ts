function limit(value: string | undefined, fallback: number) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : fallback
}

export const limits = {
  files: 5,
  fileBytes: 4_000_000,
  bots: limit(process.env.MAX_BOTS_PER_USER, 5),
  userMessages: limit(process.env.MAX_MESSAGES_PER_USER_24H, 30),
  appMessages: limit(process.env.MAX_MESSAGES_PER_DAY, 300),
  webSearches:
    process.env.MAX_WEB_SEARCHES_PER_MESSAGE === "0"
      ? 0
      : Math.min(3, limit(process.env.MAX_WEB_SEARCHES_PER_MESSAGE, 3)),
  steps: limit(process.env.MAX_STEPS_PER_TURN, 25),
}
