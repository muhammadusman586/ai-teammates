import assert from "node:assert/strict"
import { test } from "node:test"
import { createOpenAI } from "@ai-sdk/openai"
import { generateText, type ModelMessage } from "ai"

import { replayableHistory } from "@/trigger/history"

const item = (itemId: string) => ({ openai: { itemId } })

const history: ModelMessage[] = [
  { role: "user", content: "Find the date and save it" },
  {
    role: "assistant",
    content: [
      { type: "reasoning", text: "", providerOptions: item("rs_1") },
      {
        type: "tool-call",
        toolCallId: "call_1",
        toolName: "bash",
        input: { command: "date" },
        providerOptions: item("fc_1"),
      },
    ],
  },
  {
    role: "tool",
    content: [
      {
        type: "tool-result",
        toolCallId: "call_1",
        toolName: "bash",
        output: { type: "text", value: "Tuesday" },
      },
    ],
  },
  {
    role: "assistant",
    content: [
      { type: "reasoning", text: "" },
      {
        type: "tool-call",
        toolCallId: "ws_1",
        toolName: "web_search",
        input: {},
        providerExecuted: true,
        providerOptions: item("ws_1"),
      },
      {
        type: "tool-result",
        toolCallId: "ws_1",
        toolName: "web_search",
        output: { type: "json", value: {} },
      },
      {
        type: "text",
        text: "It is Tuesday.",
        providerOptions: item("msg_1"),
      },
    ],
  },
  { role: "user", content: "Thanks" },
]

async function sentInput(messages: ModelMessage[]) {
  let body: { input: { type?: string; role?: string; id?: string }[] } = {
    input: [],
  }
  const openai = createOpenAI({
    apiKey: "test",
    fetch: async (_url, init) => {
      body = JSON.parse(String(init?.body))
      return new Response("{}", { status: 400 })
    },
  })
  await generateText({
    model: openai("gpt-6.1-sol"),
    messages,
    maxRetries: 0,
  }).catch(() => undefined)
  return body.input
}

test("raw history points at a search without its reasoning", async () => {
  const input = await sentInput(history)
  assert.ok(input.some((entry) => entry.id === "ws_1"))
})

test("replayed history never points at stored OpenAI items", async () => {
  const input = await sentInput(replayableHistory(history))
  assert.deepEqual(
    input.map((entry) => entry.type ?? entry.role),
    ["user", "function_call", "function_call_output", "assistant", "user"]
  )
  assert.ok(input.every((entry) => !entry.id))
  assert.match(JSON.stringify(input), /It is Tuesday\./)
  assert.match(JSON.stringify(input), /"output":"Tuesday"/)
})

test("other provider details and the original messages are kept", () => {
  const messages: ModelMessage[] = [
    {
      role: "assistant",
      content: [
        {
          type: "text",
          text: "Hi",
          providerOptions: { openai: { itemId: "msg_1", phase: "final" } },
        },
      ],
    },
  ]
  const before = structuredClone(messages)
  assert.deepEqual(replayableHistory(messages)[0].content, [
    {
      type: "text",
      text: "Hi",
      providerOptions: { openai: { phase: "final" } },
    },
  ])
  assert.deepEqual(messages, before)
})
