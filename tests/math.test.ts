import assert from "node:assert/strict"
import { test } from "node:test"
import type { TextUIPart } from "ai"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { MessageResponse } from "@/components/ai-elements/message"
import { citedText } from "@/components/chat-sources"
import { mathText } from "@/lib/math"

function render(text: string) {
  return renderToStaticMarkup(createElement(MessageResponse, null, text))
}

test("bracket display math becomes a dollar block", () => {
  assert.equal(
    mathText("Here:\n\\[ x^2 + y^2 = z^2 \\]\nDone"),
    "Here:\n\n\n$$\nx^2 + y^2 = z^2\n$$\n\n\nDone"
  )
  const html = render("Here:\n\\[ x^2 + y^2 = z^2 \\]\nDone")
  assert.match(html, /katex-display/)
  assert.doesNotMatch(html, /\\\[/)
})

test("parenthesis math renders inline", () => {
  assert.equal(mathText("Let \\(x\\) be 1"), "Let $$x$$ be 1")
  const html = render("Let \\(x^2\\) be 1")
  assert.match(html, /katex/)
  assert.doesNotMatch(html, /katex-display/)
  assert.doesNotMatch(html, /\\\(/)
})

test("an unfinished formula renders while the reply streams", () => {
  assert.match(render("Area is \\(\\pi r^2"), /katex/)
  assert.match(render("Area:\n\\[\n\\pi r^2"), /katex-display/)
})

test("code, escapes and prices are left alone", () => {
  const same = [
    "```\n\\[ x \\]\n\\( y \\)\n```",
    "~~~tex\n\\[ x \\]\n~~~",
    "Use `\\(x\\)` and ``\\[y\\]`` literally",
    "Escaped \\\\[ not math \\\\] and \\\\( no \\\\)",
    "It costs $5 and $10 in total",
    "Plain \\n text with a \\ backslash",
  ]
  for (const text of same) assert.equal(mathText(text), text)
  assert.doesNotMatch(render("It costs $5 and $10 in total"), /katex/)
  assert.doesNotMatch(render("Use `\\(x\\)` here"), /katex/)
})

test("text after a code block still converts", () => {
  assert.equal(
    mathText("```\n\\(a\\)\n```\nThen \\(b\\)"),
    "```\n\\(a\\)\n```\nThen $$b$$"
  )
})

test("existing dollar math is untouched", () => {
  const text = "Already $$x^2$$ and\n\n$$\ny\n$$"
  assert.equal(mathText(text), text)
})

test("an unclosed inline opener across paragraphs stays literal", () => {
  const text = "Use \\( to open.\n\nNew paragraph"
  assert.equal(mathText(text), text)
})

test("citations still link after math conversion", () => {
  const part: TextUIPart = {
    type: "text",
    text: "Area is \\(\\pi r^2\\) per the source.",
    citations: [
      {
        source: {
          type: "source",
          sourceType: "url",
          id: "a",
          url: "https://example.org/area",
          title: "Area",
        },
        endIndex: 37,
      },
    ],
  }
  const html = render(citedText(part))
  assert.match(html, /katex/)
  assert.match(
    html,
    /per the source\. <button[^>]*data-streamdown="link"[^>]*>example\.org/
  )
})
