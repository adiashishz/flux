import { useCallback } from "react"
import { useNavigate } from "react-router-dom"
import { useUIStore } from "@/store/ui"

interface CardLocation {
  id: string
  board_id: string
  workspace_id: string | null
}

export function boardPath(boardId: string, workspaceId: string | null) {
  return workspaceId ? `/workspaces/${workspaceId}/boards/${boardId}` : `/boards/${boardId}`
}

/** Go to the card's board and open its note — for lists that show cards from many boards. */
export function useOpenCard() {
  const navigate = useNavigate()
  const setSelectedCard = useUIStore((s) => s.setSelectedCard)
  const openEditor = useUIStore((s) => s.openEditor)

  return useCallback(
    (card: CardLocation) => {
      navigate(boardPath(card.board_id, card.workspace_id))
      setSelectedCard(card.id)
      openEditor()
    },
    [navigate, setSelectedCard, openEditor]
  )
}
