import { metadata } from "@trigger.dev/sdk"

export const BEAT_MS = 15_000
export const BEAT_LIMIT_MS = 30 * 60_000

type Clock = {
  set: (key: string, value: number) => void
  every?: number
  limit?: number
}

export function createBeat({
  set,
  every = BEAT_MS,
  limit = BEAT_LIMIT_MS,
}: Clock) {
  let timer: ReturnType<typeof setInterval> | undefined
  let stopAt = 0

  function tick() {
    if (Date.now() >= stopAt) return stop()
    try {
      set("beat", Date.now())
    } catch {}
  }

  function stop() {
    if (timer) clearInterval(timer)
    timer = undefined
  }

  function start() {
    stopAt = Date.now() + limit
    if (timer) return tick()
    timer = setInterval(tick, every)
    timer.unref?.()
    tick()
  }

  return { start, stop, running: () => timer !== undefined }
}

export const beat = createBeat({
  set: (key, value) => {
    metadata.set(key, value)
  },
})
