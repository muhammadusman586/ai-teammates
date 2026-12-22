function limit(value: string | undefined, fallback: number) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : fallback
}

export const limits = {
  bots: limit(process.env.MAX_BOTS_PER_USER, 5),
  userMessages: limit(process.env.MAX_MESSAGES_PER_USER_24H, 30),
  appMessages: limit(process.env.MAX_MESSAGES_PER_DAY, 300),
  steps: limit(process.env.MAX_STEPS_PER_TURN, 25),
}
