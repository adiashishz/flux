import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { cn } from "@/lib/utils"
import { useUIStore } from "@/store/ui"
import relativeTime from "@/utils/relativeTime"
import { previewText } from "@/utils/notePreview"
import type { Card as CardType } from "@/types"

interface CardProps {
  card: CardType
  isBeingDragged?: boolean
}

/** The short description if there is one, else the start of the note. */
export function cardPreview(card: CardType) {
  return card.description?.trim() || previewText(card.content_preview)
}

export function Card({ card, isBeingDragged }: CardProps) {
  const setSelectedCard = useUIStore((s) => s.setSelectedCard)
  const openEditor = useUIStore((s) => s.openEditor)
  const selected = useUIStore((s) => s.editorPanelOpen && s.selectedCardId === card.id)

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: card.id, data: { type: "card" } })

  const style = { transform: CSS.Transform.toString(transform), transition }
  const preview = cardPreview(card)

  function handleClick() {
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
        "flex cursor-pointer flex-col gap-1.5 rounded-[10px] border bg-surface px-3.5 py-3 shadow-[0_1px_2px_rgba(28,28,26,0.04)] outline-none transition-[border-color,box-shadow] hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring",
        selected ? "border-brand ring-1 ring-brand" : "border-border",
        (isDragging || isBeingDragged) && "opacity-40"
      )}
    >
      <h3 className="text-sm leading-[1.4] font-[550] tracking-[-0.005em] text-text">{card.title}</h3>
      {preview && <p className="line-clamp-2 text-[13px] leading-normal text-text-2">{preview}</p>}
      <div className="mt-1 flex items-center">
        <span className="ml-auto text-xs text-text-3">{relativeTime(card.updated_at)}</span>
      </div>
    </article>
  )
}
