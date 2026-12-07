import { useMatch } from "react-router-dom"

/** The board in the URL, for components mounted in AppLayout (outside the board route). */
export function useCurrentBoardId(): string | undefined {
  const personalBoard = useMatch("/boards/:id")
  const workspaceBoard = useMatch("/workspaces/:workspaceId/boards/:id")
  // A canvas card's page belongs to its board too (the note panel and the board's caches use it).
  const canvas = useMatch("/boards/:id/canvas/:cardId")
  return (personalBoard ?? workspaceBoard ?? canvas)?.params.id
}
