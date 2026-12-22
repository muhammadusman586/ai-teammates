export const OFFLINE_CHECK_MS = 15_000
export const STALL_MS = 90_000

export type RunWait = "offline" | "expired" | "stalled" | null

export type RunProbe = { status?: string; beat?: number }

export function runProbe(run?: {
  status?: string
  metadata?: Record<string, unknown>
}): RunProbe {
  const beat = run?.metadata?.beat
  return {
    status: run?.status,
    beat: typeof beat === "number" ? beat : undefined,
  }
}

export function runWait(status?: string): RunWait {
  if (status === "QUEUED" || status === "PENDING_VERSION") return "offline"
  if (status === "EXPIRED") return "expired"
  return null
}

export function createStallWatch(
  stallMs = STALL_MS,
  now: () => number = Date.now
) {
  let beat: number | undefined
  let since = now()
  return (probe: RunProbe): RunWait => {
    const wait = runWait(probe.status)
    const at = now()
    if (wait || probe.status === undefined) {
      since = at
      return wait
    }
    if (probe.beat === undefined) return null
    if (probe.beat !== beat) {
      beat = probe.beat
      since = at
    }
    return at - since >= stallMs ? "stalled" : null
  }
}

export function watchRunWait(
  check: () => Promise<RunProbe>,
  onChange: (wait: RunWait) => void,
  every = OFFLINE_CHECK_MS,
  stallMs = STALL_MS,
  now: () => number = Date.now
) {
  let live = true
  const judge = createStallWatch(stallMs, now)
  const timer = setInterval(
    async () => {
      try {
        const next = judge(await check())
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
