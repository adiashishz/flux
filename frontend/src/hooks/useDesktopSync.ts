import { useEffect } from "react"
import { useQueryClient } from "@tanstack/react-query"
import * as desktopApi from "@/services/desktopApi"
import * as cardsApi from "@/services/cardsApi"
import { stickyKeys } from "@/hooks/queries/useStickies"
import { useConnectorWrites } from "@/hooks/useConnectorWrites"
import { useOpenCard } from "@/hooks/useOpenCard"

/** How long the main window waits after a sticky's last save before refreshing (saves come every 800ms while typing). */
const REFRESH_DELAY_MS = 1200

/**
 * The main window's side of sticky notes (desktop app only; mounted once in AppLayout):
 * - the stuck set changed: refetch it, and the cards, so an unstuck note shows its latest text;
 * - a sticky saved: refresh cards, boards and summaries a moment after the typing stops;
 * - "Open in Flux" from a sticky: open that card here;
 * - Claude wrote through the MCP connector: refresh the same way (an open note reloads itself, see EditorPanel).
 */
export function useDesktopSync() {
  const qc = useQueryClient()
  const openCard = useOpenCard()

  useConnectorWrites(desktopApi.isDesktop(), () => {
    qc.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "desktop" })
  })

  useEffect(() => {
    if (!desktopApi.isDesktop()) return
    let refresh: number | undefined

    const refreshEverything = () => {
      // Cards, boards, notes, home and dashboard all show note titles, previews or checklists.
      qc.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "desktop" })
    }
    async function open(cardId: string) {
      const [card] = await cardsApi.lookupCards([cardId])
      if (card) openCard(card)
    }

    const unsubscribe = [
      desktopApi.onStickiesChanged(async () => {
        // Cards first: a note that was just unstuck becomes editable here only with the sticky's last words.
        await qc.refetchQueries({ queryKey: ["cards"], type: "active" })
        qc.invalidateQueries({ queryKey: ["cards"], type: "inactive" })
        await qc.invalidateQueries({ queryKey: stickyKeys.all })
      }),
      desktopApi.onCardSaved(() => {
        window.clearTimeout(refresh)
        refresh = window.setTimeout(refreshEverything, REFRESH_DELAY_MS)
      }),
      desktopApi.onOpenCard((cardId) => void open(cardId)),
    ]
    // A sticky asked to open a card while this window was closed.
    desktopApi.takePendingOpen().then((cardId) => {
      if (cardId) void open(cardId)
    })

    return () => {
      window.clearTimeout(refresh)
      unsubscribe.forEach((stop) => stop())
    }
  }, [qc, openCard])
}
