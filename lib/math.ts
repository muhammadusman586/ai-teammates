const fenceStart = /^ {0,3}(`{3,}|~{3,})/

function fenceEnd(text: string, from: number, fence: string) {
  let at = text.indexOf("\n", from)
  while (at !== -1) {
    const line = text.slice(at + 1, text.indexOf("\n", at + 1) + 1 || undefined)
    const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line)
    if (close && close[1][0] === fence[0] && close[1].length >= fence.length) {
      return at + 1 + line.length
    }
    at = text.indexOf("\n", at + 1)
  }
  return text.length
}

function backtickEnd(text: string, from: number) {
  let run = from
  while (text[run] === "`") run++
  const size = run - from
  let at = run
  while (at < text.length) {
    const next = text.indexOf("`", at)
    if (next === -1) return text.length
    let end = next
    while (text[end] === "`") end++
    if (end - next === size) return end
    at = end
  }
  return text.length
}

function display(body: string) {
  return `\n\n$$\n${body.trim()}\n$$\n\n`
}

function inline(body: string) {
  return `$$${body.trim()}$$`
}

export function mathText(text: string) {
  if (!text.includes("\\[") && !text.includes("\\(")) return text
  let out = ""
  let at = 0
  let lineStart = true
  while (at < text.length) {
    const char = text[at]
    if (lineStart) {
      const fence = fenceStart.exec(
        text.slice(at, text.indexOf("\n", at) + 1 || undefined)
      )
      if (fence) {
        const end = fenceEnd(text, at, fence[1])
        out += text.slice(at, end)
        at = end
        lineStart = text[end - 1] === "\n"
        continue
      }
    }
    lineStart = char === "\n"
    if (char === "`") {
      const end = backtickEnd(text, at)
      out += text.slice(at, end)
      at = end
      continue
    }
    if (char !== "\\") {
      out += char
      at++
      continue
    }
    const next = text[at + 1]
    if (next === "[" || next === "(") {
      const close = next === "[" ? "\\]" : "\\)"
      const end = text.indexOf(close, at + 2)
      const body = text.slice(at + 2, end === -1 ? undefined : end)
      if (next === "(" && /\n\s*\n/.test(body)) {
        out += char + next
        at += 2
        continue
      }
      out += next === "[" ? display(body) : inline(body)
      at = end === -1 ? text.length : end + 2
      continue
    }
    out += next === undefined ? char : char + next
    lineStart = next === "\n"
    at += next === undefined ? 1 : 2
  }
  return out
}
