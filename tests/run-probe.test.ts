import assert from "node:assert/strict"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { test } from "node:test"
import { configure, runs } from "@trigger.dev/sdk"

import { runProbe } from "@/components/chat-wait"

function item(over: Record<string, unknown> = {}) {
  const now = new Date().toISOString()
  return {
    id: "run_live1",
    status: "EXECUTING",
    taskIdentifier: "chat",
    isQueued: false,
    isExecuting: true,
    isWaiting: false,
    isCompleted: false,
    isSuccess: false,
    isFailed: false,
    isCancelled: false,
    isTest: false,
    createdAt: now,
    updatedAt: now,
    tags: ["chat:c1"],
    costInCents: 0,
    baseCostInCents: 0,
    durationMs: 0,
    env: { id: "e1", name: "dev" },
    ...over,
  }
}

async function withApi(
  data: unknown[],
  body: (log: string[]) => Promise<void>
) {
  const log: string[] = []
  const server = createServer((request, response) => {
    log.push(`${request.method} ${request.url}`)
    response.setHeader("content-type", "application/json")
    if (request.method === "POST") {
      response.end(JSON.stringify({ id: "run_live1" }))
      return
    }
    response.end(JSON.stringify({ data, pagination: {} }))
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const { port } = server.address() as AddressInfo
  configure({
    baseURL: `http://127.0.0.1:${port}`,
    accessToken: "tr_dev_test",
  })
  try {
    await body(log)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

test("the run list carries the agent's beat through the SDK", async () => {
  await withApi(
    [item({ metadata: { beat: 1_700_000_000_000, other: "x" } })],
    async (log) => {
      const page = await runs.list({ tag: "chat:c1", limit: 1 })
      assert.match(log[0], /tag.*chat%3Ac1|chat:c1/)
      assert.deepEqual(runProbe(page.data[0]), {
        status: "EXECUTING",
        beat: 1_700_000_000_000,
      })
    }
  )
})

test("a run that never wrote a beat reads as having none", async () => {
  await withApi([item()], async () => {
    const page = await runs.list({ tag: "chat:c1", limit: 1 })
    assert.deepEqual(runProbe(page.data[0]), {
      status: "EXECUTING",
      beat: undefined,
    })
  })
})

test("a chat with no run yet reads as no signal", async () => {
  await withApi([], async () => {
    const page = await runs.list({ tag: "chat:c1", limit: 1 })
    assert.deepEqual(runProbe(page.data[0]), {
      status: undefined,
      beat: undefined,
    })
  })
})

test("an open run can be cancelled and a finished one is flagged as completed", async () => {
  await withApi(
    [
      item(),
      item({
        id: "run_done",
        status: "COMPLETED",
        isCompleted: true,
        isExecuting: false,
      }),
    ],
    async (log) => {
      const page = await runs.list({ tag: "chat:c1", limit: 2 })
      assert.equal(page.data[0].isCompleted, false)
      assert.equal(page.data[1].isCompleted, true)
      await runs.cancel(page.data[0].id)
      assert.ok(log.some((line) => /^POST .*run_live1.*cancel/.test(line)))
    }
  )
})
