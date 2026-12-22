import type { TextUIPart, UIMessage } from "ai"

import { withoutSourceMarkers } from "@/lib/source-markers"

const UNCITED_LIMIT = 5

function webUrl(value: string) {
  const url = URL.parse(value)
  if (
    !url ||
    url.username ||
    url.password ||
    !["https:", "http:"].includes(url.protocol)
  )
    return
  return url
}

export function citedText({ text, citations }: TextUIPart) {
  if (!citations?.length) return withoutSourceMarkers(text)
  const links = new Map<number, Set<string>>()
  for (const { source, endIndex } of citations) {
    if (source.sourceType !== "url") continue
    const url = webUrl(source.url)
    if (!url || text.includes(url.href)) continue
    const index = Math.min(endIndex ?? text.length, text.length)
    const group = links.get(index) ?? new Set<string>()
    group.add(` [${url.hostname}](<${url.href}>)`)
    links.set(index, group)
  }
  for (const [index, group] of [...links].sort(([a], [b]) => b - a)) {
    text = text.slice(0, index) + [...group].join("") + text.slice(index)
  }
  return withoutSourceMarkers(text)
}

export function ChatSources({ parts }: { parts: UIMessage["parts"] }) {
  const cited = new Map<string, string>()
  const retrieved = new Map<string, string>()
  for (const part of parts) {
    if (part.type === "source-url") {
      const url = webUrl(part.url)
      if (url) retrieved.set(url.href, part.title || url.hostname)
    }
    if (part.type === "text") {
      for (const { source } of part.citations ?? []) {
        if (source.sourceType !== "url") continue
        const url = webUrl(source.url)
        if (url) cited.set(url.href, source.title || url.hostname)
      }
    }
  }
  const sources = cited.size
    ? [...cited]
    : [...retrieved].slice(0, UNCITED_LIMIT)
  if (!sources.length) return null
  return (
    <nav
      aria-label="Sources"
      className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs"
    >
      <span className="text-muted-foreground">Sources</span>
      {sources.map(([href, label]) => (
        <a
          key={href}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="max-w-full truncate underline underline-offset-2"
        >
          {label}
        </a>
      ))}
    </nav>
  )
}
