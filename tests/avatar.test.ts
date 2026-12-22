import assert from "node:assert/strict"
import { test } from "node:test"
import { nanoid } from "nanoid"

import { insertBotSchema } from "@/db/schema"
import { FIRST_TEAMMATES } from "@/lib/starters"

const bot = { name: "Ada", job: "Tutor", instructions: null }
const accepts = (avatar: unknown) =>
  insertBotSchema.safeParse({ ...bot, avatar }).success

test("every avatar the app generates is accepted", () => {
  for (let i = 0; i < 1000; i++) assert.ok(accepts(nanoid()))
  for (const { avatar } of FIRST_TEAMMATES) assert.ok(accepts(avatar))
})

test("a missing avatar is left to the database default", () => {
  const { data } = insertBotSchema.safeParse(bot)
  assert.ok(data)
  assert.equal(data.avatar, undefined)
})

test("an avatar is 1 to 64 characters", () => {
  assert.ok(accepts("a"))
  assert.ok(accepts("a".repeat(64)))
  assert.ok(!accepts("a".repeat(65)))
  assert.ok(!accepts(""))
})

test("an avatar holds only letters, digits, hyphens and underscores", () => {
  for (const avatar of [
    "a b",
    "a\n",
    "<svg>",
    "https://example.com/a.png",
    "data:image/svg+xml,x",
    "é",
    "a\0",
    null,
    1,
  ])
    assert.ok(!accepts(avatar), JSON.stringify(avatar))
})
