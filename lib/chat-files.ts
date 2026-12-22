import { z } from "zod"
import { limits } from "./usage-limits"

export const outbox = "/tmp/teammate-outbox"
export const inbox = "/tmp/teammate-inbox"
export const fileName = z
  .string()
  .max(100)
  .regex(/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._()+-]*$/u)
  .refine(
    (name) =>
      !name.includes("..") &&
      !/[. ]$/.test(name) &&
      !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) &&
      new TextEncoder().encode(name).length <= 220
  )

export function cleanName(name: string) {
  const plain = name
    .normalize("NFC")
    .replace(/\s+/gu, " ")
    .replace(/[^\p{L}\p{N}\p{M} ._()+-]/gu, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .replace(/[. ]+$/, "")
  const dot = plain.lastIndexOf(".")
  const end = dot > 0 && plain.length - dot <= 12 ? plain.slice(dot) : ""
  const stem = [...plain.slice(0, plain.length - end.length)]
  while (
    stem.length + end.length > 90 ||
    new TextEncoder().encode(stem.join("") + end).length > 200
  )
    stem.pop()
  const short = (stem.join("") + end).replace(/[. ]+$/, "")
  return fileName.safeParse(short).success ? short : `file-${short}`
}

export const fileRef = z.object({
  id: z.uuid(),
  name: fileName,
  size: z.number().int().nonnegative().max(limits.fileBytes),
})
export type ChatFile = z.infer<typeof fileRef>
export const sharedFile = fileRef.extend({ botId: z.string().min(1) })
export const tooLarge = "Use up to 4 MB in total."
export const waking = "The computer may be waking up. Try again in a moment."
export const missing = "This file is no longer available."

export function fileError(files: { name: string; size: number }[]) {
  if (files.length > limits.files)
    return `Attach up to ${limits.files} files per message.`
  if (files.reduce((n, file) => n + file.size, 0) > limits.fileBytes)
    return tooLarge
  if (files.some((file) => !fileName.safeParse(file.name).success))
    return "Rename the file using letters, numbers, spaces, dots, dashes or underscores. Start with a letter or number."
}

export const attachments = z
  .array(fileRef)
  .max(limits.files)
  .refine((files) => !fileError(files))

export function fileContext(files: ChatFile[]) {
  return JSON.stringify(
    files.map(({ id, name, size }) => ({
      name,
      bytes: size,
      path: `${inbox}/${id}/${name}`,
    }))
  )
}

export function fileSize(n: number) {
  if (n < 1000) return `${n} B`
  return n < 1000000
    ? `${Math.ceil(n / 1000)} KB`
    : `${(n / 1000000).toFixed(1)} MB`
}
