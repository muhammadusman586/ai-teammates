"use client"

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import {
  ClipboardPasteIcon,
  CopyIcon,
  KeyboardIcon,
  RefreshCwIcon,
  XIcon,
} from "lucide-react"
import { type ChangeEvent, use, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { useRemoteDesktop } from "@/hooks/use-remote-desktop"
import { typedKeys } from "@/lib/typed-keys"

const typingBuffer = "_".repeat(50)

export function BotDesktop({
  name,
  url,
}: {
  name: string
  url: Promise<string>
}) {
  const latestUrl = use(url)
  // Every server render mints a new signed url; adopting it would reload the desktop, so only the refresh button does
  const [frame, setFrame] = useState({ url: latestUrl })
  const [open, setOpen] = useState(false)
  // State, not a ref: the portal reads its container on mount and falls back to <body> while it is null
  const [frameSlot, setFrameSlot] = useState<HTMLDivElement | null>(null)
  const [screen, setScreen] = useState<HTMLDivElement | null>(null)
  const keyboard = useRef<HTMLTextAreaElement>(null)
  const typed = useRef(typingBuffer)
  const { client, connected, remoteText } = useRemoteDesktop(screen, frame)
  const title = `${name}'s screen`

  async function copyFromScreen() {
    try {
      await navigator.clipboard.writeText(remoteText)
      toast.add({ title: "Copied from the screen", type: "success" })
    } catch {
      toast.add({ title: "Couldn't copy from the screen", type: "error" })
    }
  }

  async function sendClipboard() {
    try {
      client.current?.clipboardPasteFrom(await navigator.clipboard.readText())
      toast.add({
        title: "Clipboard sent. Paste it on the screen.",
        type: "success",
      })
    } catch {
      toast.add({ title: "Couldn't read your clipboard", type: "error" })
    }
  }

  function type({ target }: ChangeEvent<HTMLTextAreaElement>) {
    for (const key of typedKeys(typed.current, target.value))
      client.current?.sendKey(key, null)
    if (!target.value) target.value = typingBuffer
    typed.current = target.value
  }

  const clipboardButtons = (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Copy text from the screen"
        title="Copy text from the screen"
        disabled={!remoteText}
        onClick={copyFromScreen}
      >
        <CopyIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Send your clipboard to the screen"
        title="Send your clipboard to the screen"
        disabled={!connected}
        onClick={sendClipboard}
      >
        <ClipboardPasteIcon />
      </Button>
    </>
  )

  return (
    <div className="flex flex-col gap-3 p-4 max-md:min-h-0 max-md:flex-1 max-md:p-0">
      <div className="flex self-end max-md:me-2 max-md:mt-2">
        <div className="relative flex md:hidden">
          {clipboardButtons}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Show keyboard"
            disabled={!connected}
            onClick={() => keyboard.current?.focus()}
          >
            <KeyboardIcon />
          </Button>
          <textarea
            ref={keyboard}
            aria-label={`Type on ${title}`}
            tabIndex={-1}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            defaultValue={typingBuffer}
            onChange={type}
            className="pointer-events-none absolute inset-0 -z-10 resize-none text-base opacity-0"
          />
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Reload screen"
          onClick={() => setFrame({ url: latestUrl })}
        >
          <RefreshCwIcon />
        </Button>
      </div>
      <Dialog
        open={open}
        onOpenChange={(next, { reason }) => {
          // Keys and clicks belong to the remote desktop, so only the close button exits
          if (next || reason === "close-press") setOpen(next)
        }}
      >
        <div
          ref={setFrameSlot}
          className="relative aspect-4/3 w-full overflow-hidden rounded-xl border bg-muted max-md:aspect-auto max-md:min-h-0 max-md:flex-1 max-md:rounded-none max-md:border-0"
        >
          {/* The popup lives in the panel even when closed, so the screen is never remounted (that would reconnect it) */}
          {frameSlot && (
            <DialogPortal container={frameSlot} keepMounted>
              <DialogOverlay />
              <DialogPrimitive.Popup
                hidden={false}
                // Closed, it's only a preview: the trigger is what assistive tech should find
                aria-hidden={!open}
                initialFocus={() => screen}
                className="group absolute inset-2 flex flex-col outline-none max-md:inset-0 data-open:fixed data-open:inset-4 data-open:z-50 data-open:gap-2 data-open:rounded-xl data-open:bg-popover data-open:p-2 data-open:text-popover-foreground data-open:ring-1 data-open:ring-foreground/10"
              >
                <div className="hidden items-center justify-between ps-2 group-data-open:flex">
                  <DialogTitle>{title}</DialogTitle>
                  <div className="flex">
                    {clipboardButtons}
                    <DialogClose
                      render={<Button variant="ghost" size="icon-sm" />}
                      aria-label="Close"
                    >
                      <XIcon />
                    </DialogClose>
                  </div>
                </div>
                <div className="relative min-h-0 flex-1 overflow-hidden rounded-lg max-md:rounded-none">
                  <div
                    ref={setScreen}
                    role="application"
                    aria-label={title}
                    tabIndex={-1}
                    onFocus={(event) => {
                      if (event.target === event.currentTarget)
                        client.current?.focus()
                    }}
                    className="size-full outline-none"
                  />
                  {!connected && (
                    <p
                      role="status"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground"
                    >
                      Connecting to the screen…
                    </p>
                  )}
                </div>
              </DialogPrimitive.Popup>
            </DialogPortal>
          )}
          <DialogTrigger
            aria-label={`Open ${title}`}
            // The portal appends after this, so lift the trigger over the closed preview
            className="absolute inset-0 z-10 cursor-zoom-in rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:hidden"
          />
        </div>
      </Dialog>
      <p className="text-center text-sm text-muted-foreground max-md:hidden">
        {title}
      </p>
    </div>
  )
}
