import assert from "node:assert/strict"
import { test } from "node:test"

import {
  draftHref,
  examplesFor,
  findTeammate,
  hireRedirect,
  once,
  pickStarters,
  readDraft,
  TEAMMATES,
} from "../lib/starters"

const member = (chatId: string, job: string) => ({
  chatId,
  name: chatId,
  avatar: chatId,
  job,
})

test("ready-made teammates are complete and unique", () => {
  assert.deepEqual(
    TEAMMATES.map((t) => t.id),
    ["ada", "rex", "mia", "juno", "otto", "lena"]
  )
  assert.equal(new Set(TEAMMATES.map((t) => t.avatar)).size, TEAMMATES.length)
  for (const t of TEAMMATES) {
    assert.ok(t.name && t.job && t.instructions)
    assert.doesNotMatch(t.instructions, /https?:|www\.|website|browse/i)
  }
})

test("only known teammate ids are accepted", () => {
  assert.equal(findTeammate("ada")?.name, "Ada")
  for (const id of [
    undefined,
    "",
    "ADA",
    "bob",
    "__proto__",
    "https://evil.example",
    ["ada", "rex"],
  ])
    assert.equal(findTeammate(id), undefined)
})

test("the chosen teammate survives sign-up and sign-in", () => {
  const url = new URL(hireRedirect("/sign-up", "ada", false) ?? "", "http://x")
  assert.equal(url.pathname, "/sign-up")
  assert.equal(url.searchParams.get("redirect_url"), "/?hire=ada")
  assert.equal(url.searchParams.has("hire"), false)
  assert.equal(hireRedirect("/sign-in", "rex", true), "/?hire=rex")
})

test("unknown ids are dropped and plain visits are left alone", () => {
  assert.equal(hireRedirect("/sign-up", "//evil.example", false), "/sign-up")
  assert.equal(hireRedirect("/sign-up", "bob", true), "/")
  assert.equal(hireRedirect("/sign-up", undefined, false), undefined)
  assert.equal(hireRedirect("/sign-up", undefined, true), undefined)
})

test("every job gets three examples and none needs the web", () => {
  for (const job of [
    "Code reviewer",
    "Writing editor",
    "Tutor",
    "Research assistant",
    "Chef",
    ...TEAMMATES.map((t) => t.job),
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
