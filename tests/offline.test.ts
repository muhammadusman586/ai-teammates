import assert from "node:assert/strict"
import { mock, test } from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { OfflineNotice } from "@/components/offline-notice"
import {
  OFFLINE_CHECK_MS,
  type RunWait,
  runWait,
  watchRunWait,
} from "@/components/chat-wait"

test("only a run that has not started counts as offline", () => {
  assert.equal(runWait("QUEUED"), "offline")
  assert.equal(runWait("PENDING_VERSION"), "offline")
  assert.equal(runWait("EXPIRED"), "expired")
  for (const status of [
    "DEQUEUED",
    "EXECUTING",
    "WAITING",
    "COMPLETED",
    "FAILED",
    undefined,
  ]) {
    assert.equal(runWait(status), null)
  }
})

test("the run is checked no faster than every 15 seconds", async () => {
  mock.timers.enable({ apis: ["setInterval"] })
  try {
    const check = mock.fn(async () => "offline" as RunWait)
    const seen: RunWait[] = []
    const stop = watchRunWait(check, (wait) => seen.push(wait), 1000)
    mock.timers.tick(OFFLINE_CHECK_MS - 1)
    assert.equal(check.mock.callCount(), 0)
    mock.timers.tick(1)
    await Promise.resolve()
    await Promise.resolve()
    assert.equal(check.mock.callCount(), 1)
    assert.deepEqual(seen, ["offline"])
    stop()
  } finally {
    mock.timers.reset()
  }
})

test("the notice clears on its own once the run starts", async () => {
  mock.timers.enable({ apis: ["setInterval"] })
  try {
    const states: RunWait[] = ["offline", "offline", null]
    const check = mock.fn(async () => states.shift() ?? null)
    const seen: RunWait[] = []
    const stop = watchRunWait(check, (wait) => seen.push(wait))
    for (let i = 0; i < 3; i++) {
      mock.timers.tick(OFFLINE_CHECK_MS)
      await Promise.resolve()
      await Promise.resolve()
    }
    assert.deepEqual(seen, ["offline", "offline", null])
    stop()
  } finally {
    mock.timers.reset()
  }
})

test("a failed check keeps the last state and stopping ends the checks", async () => {
  mock.timers.enable({ apis: ["setInterval"] })
  try {
    const check = mock.fn(async (): Promise<RunWait> => {
      throw new Error("network")
    })
    const seen: RunWait[] = []
    const stop = watchRunWait(check, (wait) => seen.push(wait))
    mock.timers.tick(OFFLINE_CHECK_MS)
    await Promise.resolve()
    await Promise.resolve()
    assert.equal(check.mock.callCount(), 1)
    assert.deepEqual(seen, [])
    stop()
    mock.timers.tick(OFFLINE_CHECK_MS * 3)
    assert.equal(check.mock.callCount(), 1)
  } finally {
    mock.timers.reset()
  }
})

test("a result that lands after stopping is ignored", async () => {
  mock.timers.enable({ apis: ["setInterval"] })
  try {
    let release: (wait: RunWait) => void = () => {}
    const check = () => new Promise<RunWait>((resolve) => (release = resolve))
    const seen: RunWait[] = []
    const stop = watchRunWait(check, (wait) => seen.push(wait))
    mock.timers.tick(OFFLINE_CHECK_MS)
    stop()
    release("offline")
    await Promise.resolve()
    await Promise.resolve()
    assert.deepEqual(seen, [])
  } finally {
    mock.timers.reset()
  }
})

test("the notice says what is true for each state", () => {
  const none = renderToStaticMarkup(
    createElement(OfflineNotice, { wait: null, onRetry: () => {} })
  )
  assert.equal(none, "")
  const offline = renderToStaticMarkup(
    createElement(OfflineNotice, { wait: "offline", onRetry: () => {} })
  )
  assert.match(offline, /role="status"/)
  assert.match(offline, /offline right now/)
  assert.match(offline, /message is saved/)
  assert.doesNotMatch(offline, /Retry/)
  const expired = renderToStaticMarkup(
    createElement(OfflineNotice, { wait: "expired", onRetry: () => {} })
  )
  assert.match(expired, /offline for too long/)
  assert.match(expired, /Retry/)
})
