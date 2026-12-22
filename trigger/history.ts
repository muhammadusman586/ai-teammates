import { type ModelMessage, pruneMessages } from "ai"

function withoutItemId<T extends object>(part: T): T {
  if (!("providerOptions" in part)) return part
  const options = part.providerOptions as ModelMessage["providerOptions"]
  if (!options?.openai?.itemId) return part
  const openai = { ...options.openai }
  delete openai.itemId
  return { ...part, providerOptions: { ...options, openai } }
}

export function replayableHistory(messages: ModelMessage[]): ModelMessage[] {
  return pruneMessages({
    messages,
    reasoning: "all",
    toolCalls: [{ type: "all", tools: ["web_search"] }],
  }).map((message) =>
    message.role === "assistant" && typeof message.content !== "string"
      ? { ...message, content: message.content.map(withoutItemId) }
      : message
  )
}
