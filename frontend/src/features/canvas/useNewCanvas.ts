import { useNavigate } from "react-router-dom"
import { useCreateCard } from "@/hooks/queries/useCards"
import { canvasPath } from "@/hooks/useOpenCard"

export const NEW_CANVAS_TITLE = "Untitled canvas"

/** Creates a canvas card in a column and opens its whiteboard. Kept apart from CanvasPage, which loads lazily. */
export function useNewCanvas(boardId: string) {
  const navigate = useNavigate()
  const { mutate: createCard, isPending } = useCreateCard(boardId)
  return {
    pending: isPending,
    create: (columnId: string) =>
      createCard(
        { columnId, title: NEW_CANVAS_TITLE, kind: "canvas" },
        { onSuccess: (card) => navigate(canvasPath(boardId, card.id)) }
      ),
  }
}
