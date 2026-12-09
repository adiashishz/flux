import { useEffect, useRef } from "react"
import { useConnector } from "@/hooks/queries/useConnector"
import type { ConnectorInfo } from "@/types"

/**
 * Desktop app: Claude changed something through the MCP connector. Calls onWrite with the cards written since
 * the last look (nothing on the first one). Used by the main window to refresh and by the note editors to
 * reload a note that's open while Claude writes to it.
 */
export function useConnectorWrites(enabled: boolean, onWrite: (cardIds: string[]) => void) {
  const { data } = useConnector(enabled)
  const seen = useRef<string | null | undefined>(undefined)
  const callback = useRef(onWrite)

  useEffect(() => {
    callback.current = onWrite
  })

  useEffect(() => {
    if (!data) return
    const last = data.last_write_at
    if (seen.current === undefined || last === seen.current) {
      seen.current = last
      return
    }
    const since = seen.current
    seen.current = last
    callback.current(cardsWrittenSince(data.recent_writes, since))
  }, [data])
}

/** The cards written after `since` (all of them when nothing was written before), each once. */
export function cardsWrittenSince(writes: ConnectorInfo["recent_writes"], since: string | null) {
  // ISO times in one format, so they compare as strings.
  return [...new Set(writes.filter((write) => since === null || write.at > since).map((write) => write.card_id))]
}
