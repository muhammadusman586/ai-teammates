import type RFB from "@novnc/novnc"
import { useEffect, useRef, useState } from "react"

export function useRemoteDesktop(
  container: HTMLElement | null,
  connection: { url: string }
) {
  const client = useRef<RFB | null>(null)
  const [connected, setConnected] = useState(false)
  const [remoteText, setRemoteText] = useState("")

  useEffect(() => {
    if (!container) return
    const target = container
    let ended = false
    let retry: ReturnType<typeof setTimeout> | undefined

    function reconnect() {
      if (ended) return
      client.current = null
      setConnected(false)
      retry = setTimeout(connect, 5000)
    }

    async function connect() {
      try {
        const { default: Client } = await import("@novnc/novnc")
        if (ended) return
        const rfb = new Client(target, connection.url)
        rfb.scaleViewport = true
        rfb.background = "transparent"
        rfb.addEventListener("connect", () => {
          if (!ended) setConnected(true)
        })
        rfb.addEventListener("clipboard", ({ detail }) => {
          if (!ended) setRemoteText(detail.text)
        })
        rfb.addEventListener("disconnect", reconnect)
        client.current = rfb
      } catch {
        reconnect()
      }
    }

    void connect()
    return () => {
      ended = true
      clearTimeout(retry)
      client.current?.disconnect()
      client.current = null
      setConnected(false)
      setRemoteText("")
    }
  }, [container, connection])

  return { client, connected, remoteText }
}
