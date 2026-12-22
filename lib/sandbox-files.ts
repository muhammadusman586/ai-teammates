import type { Sandbox } from "@daytona/sdk"
import { z } from "zod"

import {
  fileName,
  inbox,
  outbox,
  missing,
  tooLarge,
  waking,
} from "./chat-files"
import { limits } from "./usage-limits"

export class TransferError extends Error {}

export type Computer = {
  base?: string
  process: Pick<Sandbox["process"], "executeCommand">
  fs: Pick<Sandbox["fs"], "uploadFile">
}

const transfer = `
import os, stat, base64, sys, json
action, uid, name, limit, base = json.loads(base64.b64decode(sys.argv[1]))
flags = os.O_DIRECTORY | os.O_NOFOLLOW
tmp = os.open(base, flags)
def folder(parent, key, create=False):
    if create:
        try:
            os.mkdir(key, 0o700, dir_fd=parent)
        except FileExistsError:
            pass
    return os.open(key, flags, dir_fd=parent)
def read(parent, key):
    fd = os.open(key, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=parent)
    info = os.fstat(fd)
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
        sys.exit(44)
    if info.st_size > limit:
        sys.exit(43)
    with os.fdopen(fd,"rb") as f:
        data = f.read(limit + 1)
    if len(data) > limit:
        sys.exit(43)
    return data
def save(root, data):
    parent = folder(tmp, root, True)
    os.mkdir(uid, 0o700, dir_fd=parent)
    target = folder(parent, uid)
    fd = os.open(name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=target)
    with os.fdopen(fd,"wb") as f:
        f.write(data)
    print(len(data))
try:
    if action == "upload":
        stage = ".incoming-" + uid
        try:
            save("${inbox.slice(5)}", read(tmp, stage))
        finally:
            os.unlink(stage, dir_fd=tmp)
    elif action == "share":
        save("teammate-shared", read(folder(tmp,"${outbox.slice(5)}"), name))
    else:
        data = read(folder(folder(tmp, "teammate-shared"), uid), name)
        print(json.dumps([len(data),base64.b64encode(data).decode()]))
except OSError:
    sys.exit(44)
`

async function run(
  sandbox: Computer,
  action: "upload" | "share" | "download",
  id: string,
  name: string
) {
  if (!z.uuid().safeParse(id).success || !fileName.safeParse(name).success)
    throw new TransferError(missing)
  const args = Buffer.from(
    JSON.stringify([action, id, name, limits.fileBytes, sandbox.base ?? "/tmp"])
  ).toString("base64")
  const { exitCode, result } = await sandbox.process.executeCommand(
    `python3 -I -S -c '${transfer}' ${args}`,
    "/",
    undefined,
    30
  )
  if (exitCode === 43) throw new TransferError(tooLarge)
  if (exitCode === 44) throw new TransferError(missing)
  if (exitCode !== 0) throw new TransferError(waking)
  return JSON.parse(result)
}

export async function uploadFile(sandbox: Computer, file: File) {
  if (!fileName.safeParse(file.name).success) throw new TransferError(missing)
  if (file.size > limits.fileBytes) throw new TransferError(tooLarge)
  const id = crypto.randomUUID()
  await sandbox.fs.uploadFile(
    Buffer.from(await file.arrayBuffer()),
    `${sandbox.base ?? "/tmp"}/.incoming-${id}`
  )
  const size = await run(sandbox, "upload", id, file.name)
  if (size !== file.size)
    throw new TransferError("Upload interrupted. Try again.")
  return { id, name: file.name, size: file.size }
}

export async function shareFile(sandbox: Computer, name: string) {
  const id = crypto.randomUUID()
  const size = z
    .number()
    .int()
    .min(0)
    .max(limits.fileBytes)
    .parse(await run(sandbox, "share", id, name))
  return { id, name, size }
}

export async function downloadFile(
  sandbox: Computer,
  id: string,
  name: string
) {
  const [size, encoded] = z
    .tuple([z.number().int().min(0).max(limits.fileBytes), z.string()])
    .parse(await run(sandbox, "download", id, name))
  const data = Buffer.from(encoded, "base64")
  if (data.length !== size) throw new TransferError(missing)
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name).replaceAll("(", "%28").replaceAll(")", "%29")}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  })
}
