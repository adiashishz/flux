import { cardPreview } from "./Card"
import type { Card as CardType } from "@/types"

export function DragOverlayCard({ card }: { card: CardType }) {
  const preview = cardPreview(card)
  return (
    <div className="flex w-72 rotate-1 cursor-grabbing flex-col gap-1.5 rounded-[10px] border border-border bg-surface px-3.5 py-3 opacity-95 shadow-xl">
      <p className="text-sm leading-[1.4] font-[550] text-text">{card.title}</p>
      {preview && <p className="line-clamp-2 text-[13px] leading-normal text-text-2">{preview}</p>}
    </div>
  )
}
