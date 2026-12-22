"use client"

import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { ShuffleIcon, Trash2Icon } from "lucide-react"
import { nanoid } from "nanoid"
import { useRouter } from "next/navigation"
import { Controller, useForm } from "react-hook-form"

import { createBot, deleteBot, updateBot } from "@/actions/bot"
import { BotMemory } from "@/components/bot-memory"
import { ChatAvatar } from "@/components/chat-avatar"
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { type bots, insertBotSchema } from "@/db/schema"
import { isRedirect } from "@/lib/redirect"
import { JOB_PRESETS, type Teammate } from "@/lib/starters"

const JOB_TAGS = Object.keys(JOB_PRESETS)

type Bot = Pick<
  typeof bots.$inferSelect,
  "id" | "name" | "avatar" | "job" | "instructions"
>

export function BotDialog({
  bot,
  teammate,
  children,
  open: openProp,
  onOpenChange,
}: {
  // Edits this bot when given, otherwise creates a new one
  bot?: Bot
  teammate?: Teammate
  children?: React.ReactElement
  // Controlled from outside when there's no trigger, e.g. opened from a menu item
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [openState, setOpenState] = useState(false)
  const open = openProp ?? openState
  const setOpen = onOpenChange ?? setOpenState

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children && <DialogTrigger render={children} />}
      <DialogContent className="flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
        {/* Popup unmounts on close, so every open starts with a fresh form */}
        <BotForm bot={bot} teammate={teammate} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function BotForm({
  bot,
  teammate,
  onDone,
}: {
  bot?: Bot
  teammate?: Teammate
  onDone: () => void
}) {
  const router = useRouter()
  const initial = bot ?? teammate
  const form = useForm({
    resolver: zodResolver(insertBotSchema),
    defaultValues: {
      name: initial?.name ?? "",
      avatar: initial?.avatar ?? nanoid(),
      job: initial?.job ?? "",
      instructions: initial?.instructions ?? "",
    },
  })

  async function onSubmit(values: Parameters<typeof createBot>[0]) {
    try {
      if (bot) await updateBot(bot.id, values)
      else {
        const result = await createBot(values)
        if (result.error) {
          form.setError("root", { message: result.error })
          return
        }
        if (result.chatId) router.push(`/chats/${result.chatId}`)
      }
      toast.add({
        title: bot ? "Teammate updated" : "Teammate created",
        type: "success",
      })
      onDone()
    } catch {
      toast.add({
        title: bot ? "Couldn't update teammate" : "Couldn't create teammate",
        type: "error",
      })
    }
  }

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="flex min-h-0 flex-1 flex-col"
    >
      <DialogHeader className="p-4 pe-12">
        <DialogTitle>{bot ? "Edit teammate" : "New teammate"}</DialogTitle>
        <DialogDescription>
          {teammate
            ? "Change anything you like first."
            : "Give them a face, a name, and a job to do."}
        </DialogDescription>
      </DialogHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-1 pb-4">
        {!teammate && (
          <Controller
            name="job"
            control={form.control}
            render={({ field }) => (
              <ToggleGroup
                aria-label="Job presets"
                variant="outline"
                className="flex-wrap"
                value={JOB_TAGS.includes(field.value) ? [field.value] : []}
                onValueChange={([tag]) => {
                  field.onChange(tag ?? "")
                  // Only replace instructions the user hasn't written themselves
                  const current = form.getValues("instructions")
                  if (
                    !current ||
                    Object.values(JOB_PRESETS).includes(current)
                  ) {
                    form.setValue("instructions", tag ? JOB_PRESETS[tag] : "")
                  }
                }}
              >
                {JOB_TAGS.map((tag) => (
                  <ToggleGroupItem
                    key={tag}
                    value={tag}
                    className="rounded-full"
                  >
                    {tag}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          />
        )}
        <FieldGroup>
          <Controller
            name="avatar"
            control={form.control}
            render={({ field }) => (
              <Field orientation="horizontal">
                <ChatAvatar seed={field.value ?? ""} className="size-12" />
                <FieldContent>
                  <FieldTitle>Face</FieldTitle>
                  <FieldDescription>
                    Shuffle until you find one you like.
                  </FieldDescription>
                </FieldContent>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => field.onChange(nanoid())}
                >
                  <ShuffleIcon data-icon="inline-start" />
                  Shuffle
                </Button>
              </Field>
            )}
          />
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="bot-name">Name</FieldLabel>
                <Input
                  {...field}
                  id="bot-name"
                  aria-invalid={fieldState.invalid}
                  placeholder="Ada"
                  autoComplete="off"
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <Controller
            name="job"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="bot-job">Job</FieldLabel>
                <Input
                  {...field}
                  id="bot-job"
                  aria-invalid={fieldState.invalid}
                  placeholder="Research assistant"
                  autoComplete="off"
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <Controller
            name="instructions"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="bot-instructions">
                  How it should work
                </FieldLabel>
                <Textarea
                  {...field}
                  value={field.value ?? ""}
                  id="bot-instructions"
                  aria-invalid={fieldState.invalid}
                  placeholder="Answer briefly, cite sources, and ask before running anything destructive."
                  rows={4}
                  className="max-h-40 resize-none"
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <FieldError>{form.formState.errors.root?.message}</FieldError>
        </FieldGroup>
        {bot && <BotMemory botId={bot.id} name={bot.name} />}
      </div>
      <DialogFooter className="mx-0 mb-0">
        {bot && <DeleteBotButton bot={bot} onDeleted={onDone} />}
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner data-icon="inline-start" />}
          {bot ? "Save changes" : "Create teammate"}
        </Button>
      </DialogFooter>
    </form>
  )
}

function DeleteBotButton({
  bot,
  onDeleted,
}: {
  bot: Bot
  onDeleted: () => void
}) {
  const [isDeleting, setIsDeleting] = useState(false)

  async function onDelete() {
    setIsDeleting(true)
    try {
      await deleteBot(bot.id)
    } catch (error) {
      if (!isRedirect(error)) {
        toast.add({ title: "Couldn't delete teammate", type: "error" })
        setIsDeleting(false)
        return
      }
    }
    toast.add({ title: "Teammate deleted", type: "success" })
    onDeleted()
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button type="button" variant="destructive" className="sm:me-auto" />
        }
      >
        <Trash2Icon data-icon="inline-start" />
        Delete
      </AlertDialogTrigger>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {bot.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes {bot.name}, their chat, what they remember, and their
            computer with everything saved on it. They also leave any group chats they are in.
            You can&apos;t undo this.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            type="button"
            variant="destructive"
            disabled={isDeleting}
            onClick={onDelete}
          >
            {isDeleting && <Spinner data-icon="inline-start" />}
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
