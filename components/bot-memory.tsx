"use client"

import { useEffect, useState } from "react"
import {
  CheckIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"

import {
  addBotMemory,
  clearBotMemories,
  deleteBotMemory,
  listBotMemories,
  updateBotMemory,
} from "@/actions/memory"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { MEMORY_LIMIT, MEMORY_MAX_LENGTH, type MemoryNote } from "@/lib/memory"

type Result = { notes: MemoryNote[] } | { error: string }

const touch = "size-11 sm:size-8"

export function BotMemory({ botId, name }: { botId: string; name: string }) {
  const [notes, setNotes] = useState<MemoryNote[] | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState("")
  const [editing, setEditing] = useState<MemoryNote | null>(null)

  useEffect(() => {
    let live = true
    listBotMemories(botId)
      .then((result) => {
        if (!live) return
        if ("notes" in result) setNotes(result.notes)
        else setError(result.error)
      })
      .catch(() => live && setError("Couldn’t load what they remember."))
    return () => {
      live = false
    }
  }, [botId])

  async function change(task: () => Promise<Result>) {
    setBusy(true)
    setError("")
    try {
      const result = await task()
      if ("error" in result) {
        setError(result.error)
        return false
      }
      setNotes(result.notes)
      return true
    } catch {
      setError("Couldn’t save that. Please try again.")
      return false
    } finally {
      setBusy(false)
    }
  }

  async function add() {
    if (!draft.trim() || busy) return
    if (await change(() => addBotMemory(botId, draft))) setDraft("")
  }

  async function save() {
    if (!editing || busy) return
    if (await change(() => updateBotMemory(botId, editing.id, editing.text)))
      setEditing(null)
  }

  const full = (notes?.length ?? 0) >= MEMORY_LIMIT

  return (
    <section
      aria-labelledby={`memory-${botId}`}
      className="flex flex-col gap-3"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={`memory-${botId}`} className="text-sm font-medium">
          What {name} remembers
        </h3>
        {notes && (
          <span className="text-xs text-muted-foreground">
            {notes.length} of {MEMORY_LIMIT}
          </span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Short notes from your chats. Only {name} uses them. Changes here save
        right away.
      </p>
      {!notes && !error && (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Spinner className="size-3.5" /> Loading…
        </p>
      )}
      {notes?.length === 0 && (
        <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          Nothing yet. {name} saves lasting things you tell them.
        </p>
      )}
      {notes && notes.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {notes.map((note) => (
            <li key={note.id} className="flex items-center gap-1 p-1.5 ps-3">
              {editing?.id === note.id ? (
                <>
                  <Input
                    aria-label={`Edit note`}
                    value={editing.text}
                    maxLength={MEMORY_MAX_LENGTH}
                    autoFocus
                    onChange={(e) =>
                      setEditing({ id: note.id, text: e.currentTarget.value })
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        void save()
                      }
                      if (e.key === "Escape") {
                        e.stopPropagation()
                        setEditing(null)
                      }
                    }}
                    className="h-11 sm:h-8"
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className={touch}
                    aria-label="Save note"
                    disabled={busy}
                    onClick={save}
                  >
                    <CheckIcon />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className={touch}
                    aria-label="Cancel editing"
                    onClick={() => setEditing(null)}
                  >
                    <XIcon />
                  </Button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
                    {note.text}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className={touch}
                    aria-label={`Edit note: ${note.text}`}
                    disabled={busy}
                    onClick={() => setEditing(note)}
                  >
                    <PencilIcon />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className={touch}
                    aria-label={`Delete note: ${note.text}`}
                    disabled={busy}
                    onClick={() =>
                      change(() => deleteBotMemory(botId, note.id))
                    }
                  >
                    <Trash2Icon />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {notes && (
        <div className="flex gap-2">
          <Input
            aria-label={`Add something for ${name} to remember`}
            placeholder={full ? "Memory is full" : "Add something to remember"}
            value={draft}
            maxLength={MEMORY_MAX_LENGTH}
            disabled={full}
            autoComplete="off"
            onChange={(e) => setDraft(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                void add()
              }
            }}
            className="h-11 sm:h-8"
          />
          <Button
            type="button"
            variant="outline"
            className="h-11 sm:h-8"
            disabled={busy || full || !draft.trim()}
            onClick={add}
          >
            <PlusIcon data-icon="inline-start" />
            Add
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {full && (
        <p className="text-xs text-muted-foreground">
          Delete a note to make room for another.
        </p>
      )}
      {notes && notes.length > 0 && (
        <AlertDialog>
          <AlertDialogTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-11 self-start text-muted-foreground sm:h-7"
              />
            }
          >
            Clear all
          </AlertDialogTrigger>
          <AlertDialogContent size="sm">
            <AlertDialogHeader>
              <AlertDialogTitle>Clear what {name} remembers?</AlertDialogTitle>
              <AlertDialogDescription>
                This deletes all {notes.length}{" "}
                {notes.length === 1 ? "note" : "notes"}. You can&apos;t undo
                this.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                type="button"
                variant="destructive"
                onClick={() => change(() => clearBotMemories(botId))}
              >
                Clear all
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </section>
  )
}
