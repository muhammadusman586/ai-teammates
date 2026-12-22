import assert from "node:assert/strict"
import { test } from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import {
  AppRouterContext,
  type AppRouterInstance,
} from "next/dist/shared/lib/app-router-context.shared-runtime.js"

test("the initial chat render shows history progress and an editable draft but blocks sending", async () => {
  process.env.DATABASE_URL = "postgresql://forge@127.0.0.1:1/offline"
  process.env.DAYTONA_API_KEY = "offline"
  const { Chat } = await import("@/components/chat")
  const html = renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: {} as AppRouterInstance },
      createElement(Chat, { chatId: "loading", draft: "my draft", bots: [] })
    )
  )
  const markup = html.replace(/ class="[^"]*"/g, "")
  assert.match(markup, /role="status"[^>]*>.*Loading messages/)
  assert.match(markup, /<textarea(?![^>]* disabled=)[^>]*>my draft<\/textarea>/)
  assert.match(markup, /<button(?=[^>]* disabled=)(?=[^>]*type="submit")/)
})
