import assert from "node:assert/strict"
import { test } from "node:test"

import { previewText } from "@/lib/preview-text"

function check(cases: [string, string][]) {
  for (const [text, expected] of cases) {
    assert.equal(previewText(text), expected)
    assert.equal(previewText(expected), expected)
  }
}

test("formulas become the word formula", () => {
  check([
    ["Use this:\n\\[x=\\frac{-b}{2a}\\]\nDone", "Use this: formula Done"],
    ["Let \\(a\\), \\(b\\) be sides.", "Let formula, formula be sides."],
    ["So\n$$\nx^2\n$$\nholds", "So formula holds"],
    ["Area is $\\pi r^2$ here", "Area is formula here"],
  ])
})

test("a saved preview cut inside a formula still reads well", () => {
  check([
    ["The roots are \\[x=\\frac{-b\\pm\\sqrt{b^2", "The roots are formula"],
    ["Here \\(x^2 + y", "Here formula"],
    ["Here $$x^2 + y", "Here formula"],
    ["Here it is \\", "Here it is"],
  ])
})

test("markdown marks are stripped", () => {
  check([
    ["# Plan\n\n> **Ship** _it_ *now*", "Plan Ship it now"],
    ["- one\n* two\n- [x] three", "one two three"],
    ["1. Mix\n2. Bake", "1. Mix 2. Bake"],
    ["***Both*** and ~~gone~~ and __bold__", "Both and gone and bold"],
    ["See [the docs](https://a.co) ![chart](b.png)", "See the docs chart"],
    ["Run `npm test`:\n```sh\nnpm ci\n```", "Run npm test: npm ci"],
    ["Up\n\n---\n\nDown", "Up Down"],
    ["| a | b |\n| --- | :-: |\n| 1 | 2 |", "a b 1 2"],
    ["| a | b | | --- | --- | | 1 | 2 |", "a b 1 2"],
    ["a | b\n--- | ---\n1 | 2", "a b 1 2"],
    ["Cost is 5\\*3", "Cost is 5*3"],
  ])
})

test("ordinary text is left alone", () => {
  for (const text of [
    "It costs $5 and $10 in total",
    "Set $HOME_DIR and $PATH",
    "2 * 3 * 4 and a*b*c",
    "Rename user_first_name to user_name",
    "yes | no",
    "Try npm run dev -- --port 3000",
    "#1 issue at 5 - 3 = 2, -4 left",
    "Array [0] (first)",
    "Call me on 03:00 😀",
  ]) {
    assert.equal(previewText(text), text)
  }
})

test("code keeps its own symbols", () => {
  check([
    ["Match `\\[error\\]` with grep", "Match [error] with grep"],
    ["```py\ndef f(*args, **kwargs):\n```", "def f(*args, **kwargs):"],
  ])
})

test("long and odd input stays quick and safe", () => {
  const start = performance.now()
  for (const piece of ["\\(", "$", "$$ ", "**a", "`", "_a ", "[", "|---", "- "])
    previewText(piece.repeat(5000))
  assert.ok(performance.now() - start < 1000)
  assert.equal(previewText(""), "")
  assert.equal(previewText(" \n "), "")
})
