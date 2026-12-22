import { withoutSourceMarkers } from "@/lib/source-markers"

const fence =
  /^ {0,3}(`{3,}|~{3,})[^\n]*\n([\s\S]*?)(?:^ {0,3}\1[^\n]*$|$(?![\s\S]))/gm
const codeSpan = /(?<!`)(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g
const bracketMath =
  /(?<!\\)\\\[[\s\S]*?(?:\\\]|$)|(?<!\\)\\\((?:(?!\n\s*\n)[\s\S])*?(?:\\\)|$)/g
const dollarMath =
  /\$\$[^$]+\$\$|\$\$(?=[^$]*[\\^_={])[^$]+$|(?<![\\$\w])\$(?=[^\s$])(?=[^$\n]*(?:\\[a-z]|[\^_]))[^$\n]*[^\s$\\]\$(?![\d$])/gi
const tableRule =
  /\|?\s*(?::?-{2,}:?|:-:?|-:)(?:\s*\|\s*(?::?-{2,}:?|:-:?|-:))+\s*\|?|\|\s*(?::?-{2,}:?|:-:?|-:)\s*\|/

export function previewText(text: string) {
  const code: string[] = []
  const keep = (_: string, __: string, body: string) =>
    `\uE000${code.push(body.replace(/\\(?=[[\]()])/g, "")) - 1}\uE000`

  let plain = withoutSourceMarkers(text)
    .slice(0, 4000)
    .replace(/\uE000/g, "")
    .replace(fence, keep)
    .replace(codeSpan, keep)
    .replace(bracketMath, "formula")
    .replace(dollarMath, "formula")

  if (tableRule.test(plain)) {
    plain = plain.replace(new RegExp(tableRule, "g"), " ").replace(/\|/g, " ")
  }

  return plain
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<(https?:\/\/[^\s>]+)>/g, "$1")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/^\s*(?:[-*_]\s*){3,}$/gm, "")
    .replace(/^\s*(?:(?:>|#{1,6}(?=\s)|[-*+](?=\s))\s*)+(?:\[[ x]\]\s)?/gim, "")
    .replace(/(\*\*|~~)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .replace(/(?<![\w*])\*(?=[^\s*])([^*\n]*[^\s*])\*(?![\w*])/g, "$1")
    .replace(/(?<!\w)(__?)(?=[^\s_])([^\n]*?[^\s_])\1(?!\w)/g, "$2")
    .replace(/`{3,}|\\$/g, "")
    .replace(/\\([*_#~`>$|!.-])/g, "$1")
    .replace(/\uE000(\d+)\uE000/g, (_, index) => code[Number(index)])
    .replace(/\s+/g, " ")
    .trim()
}
