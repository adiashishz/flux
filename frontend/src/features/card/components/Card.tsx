import { useContext } from "react"
import { useNavigate } from "react-router-dom"
import { DragDisabledContext } from "@/features/board/dragContext"
import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { cn } from "@/lib/utils"
import { useUIStore } from "@/store/ui"
import { CardBody } from "./CardBody"
import { CardActions } from "./CardActions"
import { canvasPath } from "@/hooks/useOpenCard"
import type { Card as CardType } from "@/types"

interface CardProps {
  card: CardType
  boardId: string
  isBeingDragged?: boolean
}

export function Card({ card, boardId, isBeingDragged }: CardProps) {
  const setSelectedCard = useUIStore((s) => s.setSelectedCard)
  const openEditor = useUIStore((s) => s.openEditor)
  const selected = useUIStore((s) => s.editorPanelOpen && s.selectedCardId === card.id)
  const navigate = useNavigate()

  const dragDisabled = useContext(DragDisabledContext)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: card.id, data: { type: "card" }, disabled: dragDisabled })

  const style = { transform: CSS.Transform.toString(transform), transition }

  function handleClick() {
    if (card.kind === "canvas") {
      navigate(canvasPath(boardId, card.id))
      return
    }
    setSelectedCard(card.id)
    openEditor()
  }

  return (
    <article
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === "Enter") handleClick()
      }}
      aria-label={card.title}
      className={cn(
        "group relative flex cursor-pointer flex-col gap-1.5 rounded-[10px] border bg-surface px-3.5 py-3 shadow-[0_1px_2px_rgba(28,28,26,0.04)] outline-none transition-[border-color,box-shadow] hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring",
        selected ? "border-brand ring-1 ring-brand" : "border-border",
        (isDragging || isBeingDragged) && "opacity-40"
      )}
    >
      <CardBody card={card} />
      {/* Hover menu; its trigger and popup keep presses away from the drag handle and the click-to-open. */}
      <div className="absolute top-2 right-2 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 has-data-popup-open:opacity-100">
        <CardActions
          card={card}
          boardId={boardId}
          onOpen={handleClick}
          triggerClassName="size-6.5 border border-border bg-surface shadow-[0_1px_2px_rgba(28,28,26,0.06)] hover:bg-hover"
        />
      </div>
    </article>
  )
}
