import { getToolName, isToolUIPart, type UIMessage } from "ai"
import { ChevronRightIcon } from "lucide-react"
import { useState } from "react"

import type { ToolPart } from "@/components/ai-elements/tool"
import { isMemoryTool } from "@/components/chat-memory"

const names: Record<string, string> = {
  shareFile: "Share a file",
  web_search: "Searched the web",
  bash: "Run a command",
  readFile: "Read a file",
  writeFile: "Save a file",
  listFiles: "List files",
  mouseClick: "Click",
  mouseMove: "Move the pointer",
  mouseScroll: "Scroll",
  keyboardType: "Type text",
  keyboardPress: "Press a key",
  viewScreen: "Check the screen",
  showScreen: "Share a screenshot",
  handoff: "Hand off to a teammate",
}

function statusOf(part: ToolPart, active: boolean) {
  if (part.state === "output-error") return "Failed"
  if (part.state === "output-denied") return "Denied"
  if (part.state === "output-available") {
    const result = part.output
    if (
      result &&
      typeof result === "object" &&
      "exitCode" in result &&
      typeof result.exitCode === "number" &&
      result.exitCode !== 0
    )
      return "Failed"
    return "Done"
  }
  if (!active) return "Stopped"
  return part.state === "approval-requested" ? "Needs approval" : "Running"
}

function StepDetails({ part }: { part: ToolPart }) {
  const [open, setOpen] = useState(false)
  const tool = getToolName(part)
  const screenshot = tool === "viewScreen" || tool === "showScreen"
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
        Details
      </summary>
      {open && (
        <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-muted p-3 [overflow-wrap:anywhere] whitespace-pre-wrap">
          {JSON.stringify(
            {
              input: part.input,
              output: screenshot ? undefined : part.output,
              error: part.errorText,
            },
            null,
            2
          )}
        </pre>
      )}
    </details>
  )
}

export function ChatSteps({
  parts,
  active,
}: {
  parts: UIMessage["parts"]
  active: boolean
}) {
  const steps = parts
    .filter(isToolUIPart)
    .filter(
      (part) =>
        !isMemoryTool(part) &&
        !(part.type === "tool-shareFile" && part.state === "output-available")
    )
    .filter(
      (part) =>
        part.type !== "tool-handoff" ||
        part.state === "output-error" ||
        part.state === "output-denied"
    )
    .map((part) => ({ part, status: statusOf(part, active) }))
  if (!steps.length) return null

  const searches = steps.filter(
    ({ part }) => getToolName(part) === "web_search"
  ).length
  let label = active ? "Working on its computer" : "Worked on its computer"
  if (searches === steps.length)
    label = active ? "Searching the web" : "Searched the web"
  else if (searches) label = active ? "Working" : "Work summary"
  const failed = steps.filter(
    (step) => step.status === "Failed" || step.status === "Denied"
  ).length
  const stopped = steps.some((step) => step.status === "Stopped")
  return (
    <details className="group/steps min-w-0 text-xs">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 py-1.5 text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRightIcon className="size-3.5 shrink-0 group-open/steps:rotate-90 motion-safe:transition-transform" />
        <span>
          {label} · {steps.length} {steps.length === 1 ? "step" : "steps"}
          {failed > 0 && (
            <span className="text-destructive"> · {failed} failed</span>
          )}
          {stopped && " · Stopped"}
        </span>
      </summary>
      <ol className="ms-1.5 space-y-3 border-s py-2 ps-4">
        {steps.map(({ part, status }) => (
          <li key={part.toolCallId} className="space-y-1">
            <div className="flex items-baseline gap-4">
              <span>{names[getToolName(part)] ?? "Use a tool"}</span>
              <span
                className={
                  status === "Failed" || status === "Denied"
                    ? "ms-auto text-destructive"
                    : "ms-auto text-muted-foreground"
                }
              >
                {status}
              </span>
            </div>
            <StepDetails part={part} />
          </li>
        ))}
      </ol>
    </details>
  )
}
