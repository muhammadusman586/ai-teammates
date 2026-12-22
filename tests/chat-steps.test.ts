import assert from "node:assert/strict"
import { test } from "node:test"
import type { UIMessage } from "ai"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { ChatSteps } from "@/components/chat-steps"

function render(parts: UIMessage["parts"], active = false) {
  return renderToStaticMarkup(createElement(ChatSteps, { parts, active }))
}

const command = {
  type: "tool-bash",
  state: "output-available",
  toolCallId: "cmd",
  input: { command: "raw command" },
  output: { exitCode: 0, output: "raw result" },
} as const

test("thirteen tool calls share one closed summary with plain names and lazy details", () => {
  const html = render(
    Array.from({ length: 13 }, (_, i) => ({
      ...command,
      toolCallId: String(i),
    }))
  )
  assert.equal(html.match(/Worked on its computer · 13 steps/g)?.length, 1)
  assert.doesNotMatch(html, /<details[^>]* open|raw command|raw result|bash/)
  assert.equal(html.match(/Run a command/g)?.length, 13)
  assert.equal(html.match(/>Details</g)?.length, 13)
  assert.equal(html.match(/>Done</g)?.length, 13)
})

test("non-zero exits, thrown errors and denied steps never look successful", () => {
  const html = render([
    { ...command, output: { exitCode: 1, output: "not found" } },
    {
      type: "tool-readFile",
      toolCallId: "read",
      state: "output-error",
      input: {},
      errorText: "private error",
    },
    {
      type: "tool-writeFile",
      toolCallId: "write",
      state: "output-denied",
      input: {},
      approval: { id: "id", approved: false },
    },
  ])
  assert.match(html, /3 failed/)
  assert.equal(html.match(/text-destructive">Failed/g)?.length, 2)
  assert.match(html, /text-destructive">Denied/)
  assert.doesNotMatch(html, /Done|green|private error/)
})

test("incomplete steps only run on the live reply", () => {
  const parts: UIMessage["parts"] = [
    {
      type: "tool-viewScreen",
      state: "input-available",
      toolCallId: "look",
      input: {},
    },
  ]
  assert.match(render(parts, true), /Working on its computer · 1 step/)
  assert.match(render(parts, true), />Running</)
  assert.match(render(parts), />Stopped</)
  assert.doesNotMatch(render(parts), /Running/)
})

test("text and successful handoffs stay out of the computer summary", () => {
  assert.equal(
    render([
      { type: "text", text: "answer" },
      {
        type: "tool-handoff",
        toolCallId: "team",
        state: "output-available",
        input: {},
        output: { from: "A", to: "B" },
      },
    ]),
    ""
  )
})
