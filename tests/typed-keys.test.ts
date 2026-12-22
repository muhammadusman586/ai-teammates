import assert from "node:assert/strict"
import { test } from "node:test"

import { typedKeys } from "@/lib/typed-keys"

const BACKSPACE = 0xff08
const ENTER = 0xff0d

test("typing sends only the new characters", () => {
  assert.deepEqual(typedKeys("__", "__hi"), [0x68, 0x69])
  assert.deepEqual(typedKeys("__", "__"), [])
})

test("deleting and autocorrecting send backspaces first", () => {
  assert.deepEqual(typedKeys("__", "_"), [BACKSPACE])
  assert.deepEqual(typedKeys("_teh", "_the"), [
    BACKSPACE,
    BACKSPACE,
    0x68,
    0x65,
  ])
})

test("enter, accents and emoji use the right key codes", () => {
  assert.deepEqual(typedKeys("", "\né😀"), [ENTER, 0xe9, 0x101f600])
})
