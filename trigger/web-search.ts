import { openai } from "@ai-sdk/openai"

import { limits } from "@/lib/usage-limits"

export const webSearch = openai.tools.webSearch({ searchContextSize: "low" })

export function searchStep<T extends string>(
  tools: T[],
  steps: { toolCalls: { toolName: string }[] }[]
) {
  const used = steps.reduce(
    (total, step) =>
      total +
      step.toolCalls.filter((call) => call.toolName === "web_search").length,
    0
  )
  const remaining = limits.webSearches - used
  if (remaining <= 0) {
    return { activeTools: tools.filter((name) => name !== "web_search") }
  }
  return {
    activeTools: tools,
    providerOptions: { openai: { maxToolCalls: remaining } },
  }
}
