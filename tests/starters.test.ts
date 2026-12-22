import assert from "node:assert/strict"
import { test } from "node:test"

import {
  draftHref,
  examplesFor,
  FIRST_TEAMMATES,
  JOB_PRESETS,
  once,
  pickStarters,
  readDraft,
} from "../lib/starters"

const member = (chatId: string, job: string) => ({
  chatId,
  name: chatId,
  avatar: chatId,
  job,
})

test("first teammates carry the preset instructions", () => {
  assert.deepEqual(
    FIRST_TEAMMATES.map((t) => t.job),
    ["Code reviewer", "Writing editor", "Tutor"]
  )
  for (const t of FIRST_TEAMMATES)
    assert.equal(t.instructions, JOB_PRESETS[t.job])
})

test("every job gets three examples and none needs the web", () => {
  for (const job of [
    "Code reviewer",
    "Writing editor",
    "Tutor",
    "Research assistant",
    "Chef",
  ]) {
    const examples = examplesFor(job)
    assert.equal(examples.length, 3)
    for (const text of examples)
      assert.doesNotMatch(text, /https?:|www\.|website|browse/i)
  }
})

test("starters spread across teammates and never repeat", () => {
  const picks = pickStarters([
    member("a", "Code reviewer"),
    member("b", "Tutor"),
  ])
  assert.equal(picks.length, 3)
  assert.deepEqual(
    picks.map((p) => p.chatId),
    ["a", "b", "a"]
  )
  assert.equal(new Set(picks.map((p) => p.text)).size, 3)
})

test("a single teammate still fills three starters", () => {
  const picks = pickStarters([member("a", "Writing editor")])
  assert.equal(picks.length, 3)
})

test("two teammates with the same job do not repeat a task", () => {
  const picks = pickStarters([member("a", "Tutor"), member("b", "Tutor")])
  assert.equal(new Set(picks.map((p) => p.text)).size, picks.length)
})

test("draft links round-trip and are capped", () => {
  const text = "Review this:\n\n& more"
  const url = new URL(draftHref("c1", text), "http://x")
  assert.equal(url.pathname, "/chats/c1")
  assert.equal(readDraft(url.searchParams.get("draft") ?? undefined), text)
  assert.equal(readDraft("x".repeat(900))?.length, 500)
  assert.equal(readDraft(["a", "b"]), undefined)
  assert.equal(readDraft(""), undefined)
})

test("once ignores taps while a call is running", async () => {
  let calls = 0
  let release = () => {}
  const create = once(async () => {
    calls++
    await new Promise<void>((resolve) => (release = resolve))
  })
  const first = create()
  const second = create()
  assert.equal(await second, undefined)
  release()
  await first
  assert.equal(calls, 1)
  const third = create()
  release()
  await third
  assert.equal(calls, 2)
})
