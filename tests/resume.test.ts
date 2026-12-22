import assert from "node:assert/strict"
import { test } from "node:test"
import { TriggerChatTransport } from "@trigger.dev/sdk/chat"
import { seedTranscriptCursor } from "@trigger.dev/sdk/chat/react"
import {
  createTurnGuard,
  hasPendingTurn,
  rememberTurn,
  restoreTurn,
} from "@/components/chat-turn"

test("reload uses the in-flight send and the saved transcript boundary, never an old token or partial cursor", async () => {
  const items = new Map<string, string>()
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      setItem: (key: string, value: string) => items.set(key, value),
      getItem: (key: string) => items.get(key) ?? null,
      removeItem: (key: string) => items.delete(key),
    },
  })
  const transport = new TriggerChatTransport({
    task: "chat",
    accessToken: async () => "fresh",
    onSessionChange: rememberTurn,
  })
  const mint = async () => "fresh"
  try {
    rememberTurn("a", {
      publicAccessToken: "old",
      lastEventId: "99",
      activeInputSeq: 12,
      isStreaming: true,
    })
    assert.deepEqual([...items.values()], ["12"])
    await restoreTurn(transport, "b", { messages: [] }, mint)
    assert.equal(await transport.reconnectToStream({ chatId: "b" }), null)
    await restoreTurn(
      transport,
      "a",
      { messages: [], cursors: { lastInEventId: "11" } },
      mint
    )
    seedTranscriptCursor(transport, "a", { lastOutEventId: "80" })
    const session = transport.getSession("a")
    assert.equal(session?.activeInputSeq, 12)
    assert.equal(session?.lastEventId, "80")
    assert.equal(session?.publicAccessToken, "fresh")
    assert.equal(session?.isStreaming, true)
    const prompt = { id: "new", text: "same question", botId: "chosen" }
    const history = [
      {
        id: "old",
        role: "user" as const,
        parts: [{ type: "text" as const, text: prompt.text }],
      },
      { id: "previous", role: "assistant" as const, parts: [] },
    ]
    rememberTurn("a", null)
    rememberTurn("a", session, prompt)
    assert.equal(hasPendingTurn("a"), true)
    assert.equal(hasPendingTurn("b"), false)
    const resumed = await restoreTurn(
      transport,
      "a",
      { messages: history },
      mint
    )
    assert.deepEqual(
      resumed.map((m) => m.id),
      ["old", "previous", "new"]
    )
    assert.deepEqual(resumed.at(-1), {
      id: "new",
      role: "user",
      metadata: { botId: "chosen" },
      parts: [{ type: "text", text: prompt.text }],
    })
    assert.deepEqual(
      await restoreTurn(transport, "a", { messages: history }, mint),
      resumed
    )
    assert.deepEqual(
      await restoreTurn(transport, "a", { messages: resumed }, mint),
      resumed
    )
    assert.deepEqual([...items.values()], ["12"])
    rememberTurn("a", null)
    assert.equal(items.size, 0)
    rememberTurn("a", session, prompt)
    rememberTurn("a", null)
    assert.equal(items.size, 0)
    rememberTurn("a", session, prompt)
    rememberTurn("a", { ...session!, isStreaming: false })
    assert.equal(items.size, 0)
    rememberTurn("c", {
      publicAccessToken: "old",
      activeInputSeq: 12,
      isStreaming: true,
    })
    await restoreTurn(
      transport,
      "c",
      { messages: [], cursors: { lastInEventId: "12" } },
      mint
    )
    assert.equal(items.size, 0)
    assert.equal(transport.getSession("c"), undefined)
    await restoreTurn(
      transport,
      "d",
      { messages: [{ id: "u", role: "user", parts: [] }] },
      mint
    )
    assert.equal(transport.getSession("d")?.publicAccessToken, "fresh")
  } finally {
    transport.dispose()
    Reflect.deleteProperty(globalThis, "sessionStorage")
  }
})

test(
  "the AI SDK resumes a saved prompt through Trigger and finishes once",
  { timeout: 3000 },
  async () => {
    const { Chat } = await import("@ai-sdk/react")
    const records = [
      { type: "start", messageId: "a1" },
      { type: "text-start", id: "t" },
      { type: "text-delta", id: "t", delta: "Finished" },
      { type: "text-end", id: "t" },
      { type: "finish", finishReason: "stop" },
      null,
    ].map((data, i) => ({
      seq_num: 81 + i,
      timestamp: Date.now(),
      body: data ? JSON.stringify({ data, id: String(i) }) : "",
      headers: data
        ? []
        : [
            ["trigger-control", "turn-complete"],
            ["session-in-event-id", "12"],
          ],
    }))
    let cursor: string | null = null
    const transport = new TriggerChatTransport({
      task: "chat",
      accessToken: async () => "fresh",
      fetch: async (_, init) => {
        cursor = new Headers(init.headers).get("last-event-id")
        return new Response(
          "event: batch\ndata: " +
            JSON.stringify({
              records,
              tail: { seq_num: 87, timestamp: Date.now() },
            }) +
            "\n\ndata: [DONE]\n\n",
          {
            headers: {
              "content-type": "text/event-stream",
              "X-Stream-Version": "v2",
            },
          }
        )
      },
    })
    try {
      const messages = [
        {
          id: "u1",
          role: "user" as const,
          parts: [{ type: "text" as const, text: "hello" }],
        },
      ]
      await restoreTurn(transport, "a", { messages }, async () => "fresh")
      seedTranscriptCursor(transport, "a", { lastOutEventId: "80" })
      let finished = 0
      const chat = new Chat({
        id: "a",
        messages,
        transport,
        onFinish: () => {
          finished++
        },
      })
      await chat.resumeStream()
      assert.equal(chat.error, undefined)
      assert.equal(cursor, "80")
      assert.equal(chat.status, "ready")
      assert.equal(finished, 1)
      assert.deepEqual(
        chat.messages.map((m) => m.id),
        ["u1", "a1"]
      )
      assert.equal(chat.messages[1].parts[0].text, "Finished")
      assert.equal(transport.getSession("a")?.isStreaming, false)
    } finally {
      transport.dispose()
    }
  }
)

test("two immediate sends admit only the first and unlock after it finishes", async () => {
  const send = createTurnGuard()
  const events: string[] = []
  const turn = (id: string) =>
    send(async () => {
      events.push(id)
      await Promise.resolve()
      events.push(id + " reply")
    })
  await Promise.all([turn("first"), turn("second")])
  assert.deepEqual(events, ["first", "first reply"])
  await turn("second")
  assert.deepEqual(events, ["first", "first reply", "second", "second reply"])
})
