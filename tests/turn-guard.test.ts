import assert from "node:assert/strict"
import { test } from "node:test"

import { createTurnGuard } from "../components/chat-turn"

function stuck() {
  let release = () => {}
  const turn = new Promise<void>((resolve) => (release = resolve))
  return { turn, release: () => release() }
}

test("a second send is ignored while one is running", async () => {
  const guard = createTurnGuard()
  const first = stuck()
  const sent: string[] = []
  const running = guard(() => (sent.push("first"), first.turn))
  await guard(async () => void sent.push("second"))
  assert.deepEqual(sent, ["first"])
  first.release()
  await running
  await guard(async () => void sent.push("third"))
  assert.deepEqual(sent, ["first", "third"])
})

test("a retry stops the stuck send, runs once and keeps the guard", async () => {
  const guard = createTurnGuard()
  const first = stuck()
  const second = stuck()
  const sent: string[] = []
  const interrupt = async () => first.release()
  const running = guard(() => (sent.push("first"), first.turn))
  const retry = guard(() => (sent.push("retry"), second.turn), interrupt)
  const doubleTap = guard(async () => void sent.push("double"), interrupt)
  await Promise.all([running, doubleTap])
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(sent, ["first", "retry"])
  await guard(async () => void sent.push("late"))
  assert.deepEqual(sent, ["first", "retry"])
  second.release()
  await retry
  await guard(async () => void sent.push("next"))
  assert.deepEqual(sent, ["first", "retry", "next"])
})

test("a failed send releases the guard", async () => {
  const guard = createTurnGuard()
  await assert.rejects(guard(() => Promise.reject(new Error("offline"))))
  let sent = false
  await guard(async () => void (sent = true))
  assert.ok(sent)
})
