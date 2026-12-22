"use client"

import { DownloadIcon, FileIcon, PaperclipIcon, XIcon } from "lucide-react"
import { type ReactNode, useState } from "react"

import { usePromptInputAttachments } from "@/components/ai-elements/prompt-input"
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentTitle,
} from "@/components/ui/attachment"
import { Button } from "@/components/ui/button"
import {
  attachments,
  fileSize,
  sharedFile,
  tooLarge,
  waking,
} from "@/lib/chat-files"

function endpoint(chatId: string, params: Record<string, string>) {
  return `/api/chats/${encodeURIComponent(chatId)}/files?${new URLSearchParams(params)}`
}

export async function upload(
  chatId: string,
  botId: string | undefined,
  files: File[]
) {
  const form = new FormData()
  for (const file of files) form.append("files", file)
  const response = await fetch(endpoint(chatId, botId ? { bot: botId } : {}), {
    method: "POST",
    headers: { "x-chat-upload": "1" },
    body: form,
  })
  if (!response.ok) throw new Error(await failure(response))
  return attachments.parse((await response.json()).files)
}

async function failure(response: Response) {
  if (response.status === 413) return tooLarge
  const result = await response.json().catch(() => null)
  return result?.error ?? "File transfer failed. Please try again."
}

export function AttachButton({ disabled }: { disabled: boolean }) {
  const { openFileDialog } = usePromptInputAttachments()
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      disabled={disabled}
      onClick={openFileDialog}
      aria-label="Attach files"
      title="Attach files"
      className="max-md:size-11"
    >
      <PaperclipIcon />
    </Button>
  )
}

export function FileCard({
  file,
  children,
  onRemove,
}: {
  file: { name: string; size: number }
  children?: ReactNode
  onRemove?: () => void
}) {
  return (
    <Attachment size="sm" className="w-full flex-nowrap gap-2 px-3 sm:max-w-96">
      <FileIcon className="size-4 shrink-0 text-muted-foreground" />
      <AttachmentContent>
        <AttachmentTitle title={file.name}>{file.name}</AttachmentTitle>
        <AttachmentDescription>{fileSize(file.size)}</AttachmentDescription>
      </AttachmentContent>
      {onRemove && (
        <Button
          aria-label={`Remove ${file.name}`}
          type="button"
          size="icon"
          variant="ghost"
          className="max-md:size-11"
          onClick={onRemove}
        >
          <XIcon />
        </Button>
      )}
      {children}
    </Attachment>
  )
}

export function DownloadCard({
  chatId,
  output,
}: {
  chatId: string
  output: unknown
}) {
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const parsed = sharedFile.safeParse(output)
  if (!parsed.success) return null
  const file = parsed.data

  async function save() {
    setBusy(true)
    setError("")
    try {
      const response = await fetch(
        endpoint(chatId, { id: file.id, name: file.name, bot: file.botId })
      )
      if (!response.ok) {
        setError(await failure(response))
        return
      }
      if (
        !response.headers.get("content-disposition")?.startsWith("attachment")
      )
        throw new Error()
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement("a")
      link.href = url
      link.download = file.name
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch {
      setError(waking)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-w-0">
      <FileCard file={file}>
        <Button
          type="button"
          variant="outline"
          className="max-md:h-11"
          onClick={save}
          disabled={busy}
          aria-label={`Download ${file.name}`}
        >
          <DownloadIcon /> {busy ? "Getting file…" : "Download"}
        </Button>
      </FileCard>
      {error && (
        <p role="alert" className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
