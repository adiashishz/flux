import { useCallback } from "react"
import { useNavigate } from "react-router-dom"
import { useUIStore } from "@/store/ui"
import type { CardKind } from "@/types"

interface CardLocation {
  id: string
  kind?: CardKind
  /** null for a standalone note */
  board_id: string | null
  workspace_id?: string | null
}

export function boardPath(boardId: string, workspaceId: string | null) {
  return workspaceId ? `/workspaces/${workspaceId}/boards/${boardId}` : `/boards/${boardId}`
}

/** A canvas card's whiteboard. One URL for personal and workspace boards; Back reads the workspace from the board. */
export function canvasPath(boardId: string, cardId: string) {
  return `/boards/${boardId}/canvas/${cardId}`
}

/** A standalone note's page. */
export function notePath(cardId: string) {
  return `/notes/${cardId}`
}

/** Open a card from anywhere: a standalone note goes to its page, a canvas to its whiteboard, a note opens on its board. */
export function useOpenCard() {
  const navigate = useNavigate()
  const setSelectedCard = useUIStore((s) => s.setSelectedCard)
  const openEditor = useUIStore((s) => s.openEditor)
  const closeEditor = useUIStore((s) => s.closeEditor)

  return useCallback(
    (card: CardLocation) => {
      if (card.board_id === null) {
        navigate(notePath(card.id))
        return
      }
      if (card.kind === "canvas") {
        closeEditor()
        navigate(canvasPath(card.board_id, card.id))
        return
      }
      navigate(boardPath(card.board_id, card.workspace_id ?? null))
      setSelectedCard(card.id)
      openEditor()
    },
    [navigate, setSelectedCard, openEditor, closeEditor]
  )
}
