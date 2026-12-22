import assert from "node:assert/strict"
import { test } from "node:test"
import type { UIMessage } from "ai"

import { savedReply } from "@/components/chat-turn"

function message(
  id: string,
  role: "user" | "assistant",
  text?: string
): UIMessage {
  return {
    id,
    role,
    parts: text ? [{ type: "text", text }] : [{ type: "step-start" }],
  }
}

const user = message("u2", "user", "add these up")
const saved = [
  message("u1", "user", "hi"),
  message("a1", "assistant", "hello"),
  user,
  message("a2", "assistant", "43"),
]

test("a retry answered by the recovered run shows the saved reply", () => {
  assert.equal(savedReply(saved.slice(0, 3), saved), saved)
  const empty = [...saved.slice(0, 3), message("x", "assistant")]
  assert.equal(savedReply(empty, saved), saved)
})

test("a reply already on the page is kept", () => {
  const current = [...saved.slice(0, 3), message("x", "assistant", "live")]
  assert.equal(savedReply(current, saved), current)
})

test("nothing changes until this message has a saved reply", () => {
  const current = saved.slice(0, 3)
  assert.equal(savedReply(current, saved.slice(0, 2)), current)
  assert.equal(savedReply(current, saved.slice(0, 3)), current)
  assert.deepEqual(savedReply([], saved), [])
})
