import assert from "node:assert/strict"
import { mock, test } from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { resendPrompt } from "@/components/chat-turn"
import {
  createStallWatch,
  OFFLINE_CHECK_MS,
  type RunProbe,
  type RunWait,
  runProbe,
  runWait,
  STALL_MS,
  watchRunWait,
} from "@/components/chat-wait"
import { OfflineNotice } from "@/components/offline-notice"
import { createBeat } from "@/trigger/beat"

function clock(start = 1_000_000) {
  let time = start
  return {
    now: () => time,
    advance: (ms: number) => {
      time += ms
    },
  }
}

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

test("the run's status and beat are read from its metadata", () => {
  assert.deepEqual(runProbe(undefined), { status: undefined, beat: undefined })
  assert.deepEqual(
    runProbe({ status: "EXECUTING", metadata: { beat: 42, other: 1 } }),
    { status: "EXECUTING", beat: 42 }
  )
  assert.deepEqual(
    runProbe({ status: "EXECUTING", metadata: { beat: "soon" } }),
    { status: "EXECUTING", beat: undefined }
  )
  assert.deepEqual(runProbe({ status: "WAITING" }), {
    status: "WAITING",
    beat: undefined,
  })
})

test("a dead runner: the run stays EXECUTING, the beat stops, and the stall shows after 90 s", () => {
  const time = clock()
  const judge = createStallWatch(STALL_MS, time.now)
  const dead: RunProbe = { status: "EXECUTING", beat: 111 }
  const seen: RunWait[] = []
  for (let i = 0; i < 8; i++) {
    seen.push(judge(dead))
    time.advance(OFFLINE_CHECK_MS)
  }
  assert.deepEqual(seen.slice(0, 6), Array(6).fill(null))
  assert.deepEqual(seen.slice(6), ["stalled", "stalled"])
})

test("a dead runner whose run is already over is also stalled", () => {
  const time = clock()
  const judge = createStallWatch(STALL_MS, time.now)
  const ended: RunProbe = { status: "SYSTEM_FAILURE", beat: 5 }
  assert.equal(judge(ended), null)
  time.advance(STALL_MS)
  assert.equal(judge(ended), "stalled")
})

test("a slow but healthy reply never shows as offline, however long it takes", () => {
  const time = clock()
  const judge = createStallWatch(STALL_MS, time.now)
  let beat = 1000
  for (let i = 0; i < 80; i++) {
    time.advance(OFFLINE_CHECK_MS)
    beat += OFFLINE_CHECK_MS
    assert.equal(judge({ status: "EXECUTING", beat }), null)
  }
})

test("a computer that takes minutes to wake is not offline while the agent keeps beating", () => {
  const time = clock()
  const judge = createStallWatch(STALL_MS, time.now)
  const states: RunWait[] = []
  for (let i = 0; i < 20; i++) {
    time.advance(OFFLINE_CHECK_MS)
    states.push(judge({ status: "EXECUTING", beat: i % 2 === 0 ? i : i + 0.5 }))
  }
  assert.ok(states.every((state) => state === null))
})

test("without any beat there is no claim: old agent versions and runs that have not beaten yet", () => {
  const time = clock()
  const judge = createStallWatch(STALL_MS, time.now)
  for (let i = 0; i < 30; i++) {
    assert.equal(judge({ status: "EXECUTING" }), null)
    time.advance(OFFLINE_CHECK_MS)
  }
  assert.equal(judge({ status: undefined }), null)
})

test("a refresh starts a new window instead of showing the stall at once", () => {
  const time = clock()
  const before = createStallWatch(STALL_MS, time.now)
  const dead: RunProbe = { status: "EXECUTING", beat: 7 }
  before(dead)
  time.advance(STALL_MS + OFFLINE_CHECK_MS)
  assert.equal(before(dead), "stalled")
  const after = createStallWatch(STALL_MS, time.now)
  assert.equal(after(dead), null)
  time.advance(STALL_MS - 1)
  assert.equal(after(dead), null)
  time.advance(1)
  assert.equal(after(dead), "stalled")
})

test("after a refresh a healthy run that beats again is not flagged", () => {
  const time = clock()
  const judge = createStallWatch(STALL_MS, time.now)
  assert.equal(judge({ status: "EXECUTING", beat: 10 }), null)
  time.advance(OFFLINE_CHECK_MS)
  assert.equal(judge({ status: "EXECUTING", beat: 25 }), null)
  time.advance(STALL_MS)
  assert.equal(judge({ status: "EXECUTING", beat: 40 }), null)
})

test("recovery: the stall clears as soon as the beat moves again, and queued or expired still win", () => {
  const time = clock()
  const judge = createStallWatch(STALL_MS, time.now)
  judge({ status: "EXECUTING", beat: 1 })
  time.advance(STALL_MS)
  assert.equal(judge({ status: "EXECUTING", beat: 1 }), "stalled")
  time.advance(OFFLINE_CHECK_MS)
  assert.equal(judge({ status: "EXECUTING", beat: 2 }), null)
  assert.equal(judge({ status: "QUEUED", beat: 2 }), "offline")
  assert.equal(judge({ status: "EXPIRED", beat: 2 }), "expired")
  time.advance(STALL_MS - 1)
  assert.equal(judge({ status: "EXECUTING", beat: 2 }), null)
})

test("the run is checked no faster than every 15 seconds", async () => {
  mock.timers.enable({ apis: ["setInterval"] })
  try {
    const check = mock.fn(async (): Promise<RunProbe> => ({ status: "QUEUED" }))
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
    const states = ["QUEUED", "QUEUED", "EXECUTING"]
    const check = mock.fn(async (): Promise<RunProbe> => ({
      status: states.shift(),
    }))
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
    const check = mock.fn(async (): Promise<RunProbe> => {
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
    let release: (probe: RunProbe) => void = () => {}
    const check = () => new Promise<RunProbe>((resolve) => (release = resolve))
    const seen: RunWait[] = []
    const stop = watchRunWait(check, (wait) => seen.push(wait))
    mock.timers.tick(OFFLINE_CHECK_MS)
    stop()
    release({ status: "QUEUED" })
    await Promise.resolve()
    await Promise.resolve()
    assert.deepEqual(seen, [])
  } finally {
    mock.timers.reset()
  }
})

test("the watch shows a stall after 90 s of an unchanged beat and clears when it moves", async () => {
  mock.timers.enable({ apis: ["setInterval"] })
  try {
    const time = clock()
    let beat = 1
    const check = async (): Promise<RunProbe> => ({ status: "EXECUTING", beat })
    const seen: RunWait[] = []
    const stop = watchRunWait(
      check,
      (wait) => seen.push(wait),
      OFFLINE_CHECK_MS,
      STALL_MS,
      time.now
    )
    for (let i = 0; i < 8; i++) {
      time.advance(OFFLINE_CHECK_MS)
      mock.timers.tick(OFFLINE_CHECK_MS)
      await Promise.resolve()
      await Promise.resolve()
    }
    assert.equal(seen.at(5), null)
    assert.equal(seen.at(-1), "stalled")
    beat = 2
    time.advance(OFFLINE_CHECK_MS)
    mock.timers.tick(OFFLINE_CHECK_MS)
    await Promise.resolve()
    await Promise.resolve()
    assert.equal(seen.at(-1), null)
    stop()
  } finally {
    mock.timers.reset()
  }
})

test("the agent beats right away, every 15 s, and only until the turn ends", () => {
  mock.timers.enable({ apis: ["setInterval", "Date"] })
  try {
    const writes: [string, number][] = []
    const beat = createBeat({ set: (key, value) => writes.push([key, value]) })
    beat.start()
    assert.equal(writes.length, 1)
    assert.equal(writes[0][0], "beat")
    mock.timers.tick(15_000)
    mock.timers.tick(15_000)
    assert.equal(writes.length, 3)
    assert.notEqual(writes[1][1], writes[2][1])
    beat.stop()
    assert.equal(beat.running(), false)
    mock.timers.tick(60_000)
    assert.equal(writes.length, 3)
  } finally {
    mock.timers.reset()
  }
})

test("starting the beat twice keeps one timer, and a stuck turn can't beat forever", () => {
  mock.timers.enable({ apis: ["setInterval", "Date"] })
  try {
    const writes: number[] = []
    const beat = createBeat({
      set: (_key, value) => writes.push(value),
      limit: 40_000,
    })
    beat.start()
    beat.start()
    mock.timers.tick(15_000)
    assert.equal(writes.length, 3)
    mock.timers.tick(15_000)
    mock.timers.tick(15_000)
    mock.timers.tick(15_000)
    assert.equal(beat.running(), false)
    const count = writes.length
    mock.timers.tick(120_000)
    assert.equal(writes.length, count)
  } finally {
    mock.timers.reset()
  }
})

test("a failing metadata write never breaks the turn", () => {
  mock.timers.enable({ apis: ["setInterval", "Date"] })
  try {
    const beat = createBeat({
      set: () => {
        throw new Error("no run")
      },
    })
    beat.start()
    mock.timers.tick(30_000)
    beat.stop()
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
  const stalled = renderToStaticMarkup(
    createElement(OfflineNotice, { wait: "stalled", onRetry: () => {} })
  )
  assert.match(stalled, /haven’t responded for a while/)
  assert.match(stalled, /may be offline/)
  assert.doesNotMatch(stalled, /they’ll answer when/)
  assert.match(stalled, /Retry/)
  const expired = renderToStaticMarkup(
    createElement(OfflineNotice, { wait: "expired", onRetry: () => {} })
  )
  assert.match(expired, /offline for too long/)
  assert.match(expired, /Retry/)
})

test("Retry sends the same message id with its text, teammate and files", () => {
  const files = [
    { id: "11111111-1111-4111-8111-111111111111", name: "a.txt", size: 12 },
    { id: "22222222-2222-4222-8222-222222222222", name: "b.pdf", size: 3400 },
  ]
  const user = {
    id: "msg-1",
    role: "user" as const,
    metadata: { botId: "bot-9", files },
    parts: [
      { type: "text" as const, text: "Summarise" },
      { type: "text" as const, text: "these" },
    ],
  }
  const { pending, message, options } = resendPrompt(user)
  assert.deepEqual(pending, {
    id: "msg-1",
    text: "Summarise\nthese",
    botId: "bot-9",
    files,
  })
  assert.equal(message.messageId, "msg-1")
  assert.equal(message.id, "msg-1")
  assert.deepEqual(options.metadata, { botId: "bot-9", files })
})

test("Retry of a message without files or a teammate carries none", () => {
  const { pending, options } = resendPrompt({
    id: "m",
    role: "user" as const,
    metadata: undefined,
    parts: [{ type: "text" as const, text: "hi" }],
  })
  assert.deepEqual(pending, {
    id: "m",
    text: "hi",
    botId: undefined,
    files: undefined,
  })
  assert.equal(options.metadata, undefined)
})
