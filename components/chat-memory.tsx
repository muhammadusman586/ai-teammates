import { getToolName, isToolUIPart, type UIMessage } from "ai"
import { BrainIcon } from "lucide-react"

const lines = {
  remember: "will remember this",
  updateMemory: "updated a note about you",
  forgetMemory: "forgot a note about you",
}

type Part = UIMessage["parts"][number]

export function isMemoryTool(part: Part) {
  return isToolUIPart(part) && Object.hasOwn(lines, getToolName(part))
}

export function MemoryNote({ part }: { part: Part }) {
  if (!isToolUIPart(part) || part.state !== "output-available") return null
  const output = part.output as { ok?: boolean; name?: string } | undefined
  if (!output?.ok) return null
  const line = lines[getToolName(part) as keyof typeof lines]
  return (
    <p className="flex animate-in items-center gap-1.5 text-xs text-muted-foreground duration-500 fade-in motion-reduce:animate-none">
      <BrainIcon className="size-3.5 shrink-0" />
      {output.name} {line}
    </p>
  )
}
