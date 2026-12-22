import assert from "node:assert/strict"
import { test } from "node:test"
import type { TextUIPart } from "ai"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { MessageResponse } from "@/components/ai-elements/message"
import { ChatSources, citedText } from "@/components/chat-sources"
import { ChatSteps } from "@/components/chat-steps"
import { previewText } from "@/lib/preview-text"

function citation(url: string, endIndex: number) {
  return {
    source: {
      type: "source" as const,
      sourceType: "url" as const,
      id: url,
      url,
      title: "Example",
    },
    endIndex,
  }
}

test("inline references are clickable, ordered and deduplicated below the reply", () => {
  const first = citation("https://example.org/first", 6)
  const second = citation("https://example.org/second", 14)
  const part: TextUIPart = {
    type: "text",
    text: "First. Second.",
    citations: [first, first, second],
  }
  const body = renderToStaticMarkup(
    createElement(MessageResponse, null, citedText(part))
  )
  assert.equal(
    citedText(part),
    "First. [example.org](<https://example.org/first>) Second. [example.org](<https://example.org/second>)"
  )
  assert.equal(body.match(/data-streamdown="link"/g)?.length, 2)
  const links = renderToStaticMarkup(
    createElement(ChatSources, {
      parts: [
        part,
        {
          type: "source-url",
          sourceId: "extra",
          url: "https://example.org/uncited",
        },
      ],
    })
  )
  assert.equal(links.match(/href=/g)?.length, 2)
  assert.match(
    links,
    /href="https:\/\/example.org\/first".*href="https:\/\/example.org\/second"/
  )
  assert.doesNotMatch(links, /uncited/)
})

test("unsafe links are ignored and plain source events work without annotations", () => {
  const invalid = [
    "javascript:alert(1)",
    "data:text/html,hello",
    "https://name:pw@example.org/",
    "bad",
  ]
  assert.equal(
    citedText({
      type: "text",
      text: "Safe",
      citations: invalid.map((url) => citation(url, 4)),
    }),
    "Safe"
  )
  const html = renderToStaticMarkup(
    createElement(ChatSources, {
      parts: [...invalid, "https://example.org/"].map((url) => ({
        type: "source-url" as const,
        sourceId: url,
        url,
      })),
    })
  )
  assert.equal(html.match(/href=/g)?.length, 1)
  assert.match(html, /href="https:\/\/example.org\/"/)
})

test("search steps are named without claiming computer access", () => {
  const html = renderToStaticMarkup(
    createElement(ChatSteps, {
      active: false,
      parts: [
        {
          type: "tool-web_search",
          toolCallId: "ws",
          state: "output-available",
          input: {},
          output: {},
        },
      ],
    })
  )
  assert.match(html, /Searched the web · 1 step/)
  assert.doesNotMatch(html, /computer|web_search/)
})

test("raw source markers never show in replies or previews", () => {
  const marker =
    "\uE200cite\uE202turn337858search1\uE202turn494717search0\uE201"
  const text = `Released **December 8**. ${marker} That is 9 days.`
  assert.equal(
    citedText({ type: "text", text }),
    "Released **December 8**. That is 9 days."
  )
  assert.equal(previewText(text), "Released December 8. That is 9 days.")
  assert.equal(
    citedText({ type: "text", text: "Still typing \uE200cite\uE202turn3" }),
    "Still typing"
  )
  assert.equal(
    citedText({
      type: "text",
      text: `First. ${marker} Second.`,
      citations: [citation("https://example.org/first", 6)],
    }),
    "First. [example.org](<https://example.org/first>) Second."
  )
})

test("uncited sources are limited to the first five", () => {
  const html = renderToStaticMarkup(
    createElement(ChatSources, {
      parts: Array.from({ length: 12 }, (_, index) => ({
        type: "source-url" as const,
        sourceId: String(index),
        url: `https://example.org/${index}`,
      })),
    })
  )
  assert.equal(html.match(/href=/g)?.length, 5)
})
