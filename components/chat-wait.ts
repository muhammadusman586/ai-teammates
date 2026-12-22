export const OFFLINE_CHECK_MS = 15_000

export type RunWait = "offline" | "expired" | null

export function runWait(status?: string): RunWait {
  if (status === "QUEUED" || status === "PENDING_VERSION") return "offline"
  if (status === "EXPIRED") return "expired"
  return null
}

export function watchRunWait(
  check: () => Promise<RunWait>,
  onChange: (wait: RunWait) => void,
  every = OFFLINE_CHECK_MS
) {
  let live = true
  const timer = setInterval(
    async () => {
      try {
        const next = await check()
        if (live) onChange(next)
      } catch {}
    },
    Math.max(every, OFFLINE_CHECK_MS)
  )
  return () => {
    live = false
    clearInterval(timer)
  }
}
