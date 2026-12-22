import assert from "node:assert/strict"
import { test } from "node:test"
import { TriggerChatTransport } from "@trigger.dev/sdk/chat"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { ChatSteps } from "@/components/chat-steps"
import { DownloadCard, FileCard } from "@/components/chat-files"
import { fileSize } from "@/lib/chat-files"
import { rememberTurn, restoreTurn } from "@/components/chat-turn"

const id = "7b0c4a52-6f0e-4a35-9a63-2a6d0d6c1f10"

test("a shared file shows its name, size and a download button", () => {
  const html = renderToStaticMarkup(
    createElement(DownloadCard, {
      chatId: "c1",
      output: { id, name: "report.pdf", size: 1_250_000, botId: "b1" },
    })
  )
  assert.match(html, /report\.pdf/)
  assert.match(html, /1\.3 MB/)
  assert.match(html, /aria-label="Download report\.pdf"/)
  assert.match(html, /max-md:h-11/)
})

test("a shared-file result with a bad id or name renders nothing", () => {
  for (const output of [
    { id: "../x", name: "a.txt", size: 1, botId: "b" },
    { id, name: "../a.txt", size: 1, botId: "b" },
    { id, name: "a.txt", size: 1 },
    { id, name: "a.txt", size: 99_000_000, botId: "b" },
    null,
    "oops",
  ])
    assert.equal(
      renderToStaticMarkup(
        createElement(DownloadCard, { chatId: "c", output })
      ),
      ""
    )
})

test("an attached file card has a remove button only when it can be removed", () => {
  const file = { name: "notes.txt", size: 12 }
  assert.doesNotMatch(
    renderToStaticMarkup(createElement(FileCard, { file })),
    /Remove/
  )
  const html = renderToStaticMarkup(
    createElement(FileCard, { file, onRemove: () => {} })
  )
  assert.match(html, /aria-label="Remove notes\.txt"/)
  assert.match(html, /max-md:size-11/)
})

test("sizes read plainly", () => {
  assert.equal(fileSize(0), "0 B")
  assert.equal(fileSize(999), "999 B")
  assert.equal(fileSize(1000), "1 KB")
  assert.equal(fileSize(4_000_000), "4.0 MB")
})

test("a shared file is a card, not a step in the computer summary, until it fails", () => {
  const part = (state: string) =>
    ({
      type: "tool-shareFile",
      toolCallId: "s",
      state,
      input: { name: "a.txt" },
      ...(state === "output-available"
        ? { output: { id, name: "a.txt", size: 1, botId: "b" } }
        : { errorText: "File limit reached for this reply." }),
    }) as never
  assert.equal(
    renderToStaticMarkup(
      createElement(ChatSteps, {
        parts: [part("output-available")],
        active: false,
      })
    ),
    ""
  )
  assert.match(
    renderToStaticMarkup(
      createElement(ChatSteps, { parts: [part("output-error")], active: false })
    ),
    /Share a file/
  )
})

test("a retried message after a reload keeps its files", async () => {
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
  const files = [{ id, name: "a.txt", size: 3 }]
  rememberTurn(
    "a",
    {
      publicAccessToken: "old",
      lastEventId: "1",
      activeInputSeq: 2,
      isStreaming: true,
    },
    { id: "m1", text: "see file", botId: "b", files }
  )
  const restored = await restoreTurn(
    transport,
    "a",
    { messages: [] },
    async () => "fresh"
  )
  assert.deepEqual(restored.at(-1)?.metadata, { botId: "b", files })
  rememberTurn("a", null)
})
