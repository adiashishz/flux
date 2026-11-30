import { useMatch } from "react-router-dom"

/** The board in the URL, for components mounted in AppLayout (outside the board route). */
export function useCurrentBoardId(): string | undefined {
  const personalBoard = useMatch("/boards/:id")
  const workspaceBoard = useMatch("/workspaces/:workspaceId/boards/:id")
  return (personalBoard ?? workspaceBoard)?.params.id
}
