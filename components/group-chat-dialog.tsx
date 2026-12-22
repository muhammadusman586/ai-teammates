"use client"

import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Trash2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { Controller, useForm, useWatch } from "react-hook-form"

import {
  createGroupChat,
  deleteGroupChat,
  updateGroupChat,
} from "@/actions/chat"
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
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { insertGroupChatSchema } from "@/db/schema"
import { isRedirect } from "@/lib/redirect"
import type { BotListItem } from "@/queries/bot"

type Group = { id: string; name: string; botIds: string[] }

export function GroupChatDialog({
  bots,
  group,
  open,
  onOpenChange,
}: {
  bots: BotListItem[]
  group?: Group
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
        {/* Popup unmounts on close, so every open starts with a fresh form */}
        <GroupChatForm
          bots={bots}
          group={group}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

function GroupChatForm({
  bots,
  group,
  onDone,
}: {
  bots: BotListItem[]
  group?: Group
  onDone: () => void
}) {
  const router = useRouter()
  const form = useForm({
    resolver: zodResolver(insertGroupChatSchema),
    defaultValues: {
      name: group?.name ?? "",
      botIds: group?.botIds.filter((id) => bots.some((b) => b.id === id)) ?? [],
    },
  })
  const picked = useWatch({ control: form.control, name: "botIds" }).length

  async function onSubmit(values: Parameters<typeof createGroupChat>[0]) {
    try {
      if (group) {
        await updateGroupChat(group.id, values)
        toast.add({ title: "Group updated", type: "success" })
        onDone()
      } else {
        const { chatId } = await createGroupChat(values)
        toast.add({ title: "Group created", type: "success" })
        onDone()
        router.push(`/chats/${chatId}`)
      }
    } catch {
      toast.add({
        title: group ? "Couldn't update group" : "Couldn't create group",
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
        <DialogTitle>
          {group ? "Edit group chat" : "New group chat"}
        </DialogTitle>
        <DialogDescription>
          {group
            ? "Rename the group or change who is in it."
            : "Name the group and pick who is in it."}
        </DialogDescription>
      </DialogHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
        <FieldGroup>
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="group-name">Name</FieldLabel>
                <Input
                  {...field}
                  id="group-name"
                  aria-invalid={fieldState.invalid}
                  placeholder="Weekend plans"
                  autoComplete="off"
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <Controller
            name="botIds"
            control={form.control}
            render={({ field, fieldState }) => (
              <FieldSet data-invalid={fieldState.invalid}>
                <FieldLegend variant="label">To</FieldLegend>
                <FieldGroup data-slot="checkbox-group">
                  {bots.map((bot) => (
                    <Field
                      key={bot.id}
                      orientation="horizontal"
                      data-invalid={fieldState.invalid}
                      className="min-h-11 items-center"
                    >
                      <Checkbox
                        id={`group-bot-${bot.id}`}
                        aria-invalid={fieldState.invalid}
                        checked={field.value.includes(bot.id)}
                        onCheckedChange={(checked) =>
                          field.onChange(
                            checked
                              ? [...field.value, bot.id]
                              : field.value.filter((id) => id !== bot.id)
                          )
                        }
                      />
                      <FieldLabel
                        htmlFor={`group-bot-${bot.id}`}
                        className="min-w-0 flex-1 font-normal"
                      >
                        <ChatAvatar seed={bot.avatar} className="size-8" />
                        <span className="grid min-w-0">
                          <span className="truncate">{bot.name}</span>
                          <span className="truncate text-xs text-muted-foreground">
                            {bot.job}
                          </span>
                        </span>
                      </FieldLabel>
                    </Field>
                  ))}
                </FieldGroup>
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </FieldSet>
            )}
          />
        </FieldGroup>
      </div>
      <DialogFooter className="mx-0 mb-0">
        {group && <DeleteGroupButton group={group} onDeleted={onDone} />}
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button
          type="submit"
          disabled={form.formState.isSubmitting || picked < 2}
        >
          {form.formState.isSubmitting && <Spinner data-icon="inline-start" />}
          {group ? "Save changes" : "Create group chat"}
        </Button>
      </DialogFooter>
    </form>
  )
}

function DeleteGroupButton({
  group,
  onDeleted,
}: {
  group: Group
  onDeleted: () => void
}) {
  const [isDeleting, setIsDeleting] = useState(false)

  async function onDelete() {
    setIsDeleting(true)
    try {
      await deleteGroupChat(group.id)
    } catch (error) {
      if (!isRedirect(error)) {
        toast.add({ title: "Couldn't delete group", type: "error" })
        setIsDeleting(false)
        return
      }
    }
    toast.add({ title: "Group deleted", type: "success" })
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
          <AlertDialogTitle>Delete {group.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes the group chat. Your teammates stay. You can&apos;t
            undo this.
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
