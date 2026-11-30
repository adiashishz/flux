import { CardBody } from "./CardBody"
import type { Card as CardType } from "@/types"

export function DragOverlayCard({ card }: { card: CardType }) {
  return (
    <div className="flex w-72 rotate-1 cursor-grabbing flex-col gap-1.5 rounded-[10px] border border-border bg-surface px-3.5 py-3 opacity-95 shadow-xl">
      <CardBody card={card} />
    </div>
  )
}
