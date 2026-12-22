import { fileComputer } from "@/db/chat-files"
import { daytona } from "@/lib/daytona"
import { fileError, missing, tooLarge, waking } from "@/lib/chat-files"
import {
  type Computer,
  downloadFile,
  TransferError,
  uploadFile,
} from "@/lib/sandbox-files"
import { limits } from "@/lib/usage-limits"

export async function connectComputer(sandboxId: string) {
  const sandbox = await daytona.get(sandboxId)
  if (sandbox.state === "starting") await sandbox.waitUntilStarted()
  else if (sandbox.state !== "started") await sandbox.start()
  return sandbox
}

function fail(error: string, status = 400) {
  return Response.json({ error }, { status })
}

export async function handleFiles(
  userId: string,
  chatId: string,
  request: Request,
  connect: (sandboxId: string) => Promise<Computer>
) {
  const query = new URL(request.url).searchParams
  const recipient = await fileComputer(userId, chatId, query.get("bot"))
  if (!recipient?.sandboxId)
    return fail("This teammate is no longer available.", 404)
  try {
    let files: File[] = []
    if (request.method === "POST") {
      if (request.headers.get("x-chat-upload") !== "1")
        return fail("Invalid upload.", 403)
      const bytes = Number(request.headers.get("content-length"))
      if (!bytes || bytes > limits.fileBytes + 64000) return fail(tooLarge, 413)
      const form = await request.formData()
      files = form
        .getAll("files")
        .filter((file): file is File => typeof file !== "string")
      if (!files.length) return fail("Choose a file first.")
      const error = fileError(files)
      if (error) return fail(error, error === tooLarge ? 413 : 400)
    }
    const sandbox = await connect(recipient.sandboxId)
    if (request.method === "GET")
      return await downloadFile(
        sandbox,
        query.get("id") ?? "",
        query.get("name") ?? ""
      )
    const uploaded = await Promise.all(
      files.map((file) => uploadFile(sandbox, file))
    )
    return Response.json({ files: uploaded })
  } catch (error) {
    if (error instanceof TransferError)
      return fail(error.message, error.message === missing ? 404 : 400)
    return fail(waking, 503)
  }
}
