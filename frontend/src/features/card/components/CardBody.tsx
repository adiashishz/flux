import { CheckSquare, Pin } from "lucide-react"
import { cn } from "@/lib/utils"
import relativeTime from "@/utils/relativeTime"
import { previewText } from "@/utils/notePreview"
import { DueChip } from "./DueChip"
import { TagChip } from "@/features/tags/TagChip"
import { CanvasTile } from "@/components/common/CanvasTile"
import type { Card as CardType } from "@/types"

/** The short description if there is one, else the start of the note. */
export function cardPreview(card: CardType) {
  return card.description?.trim() || previewText(card.content_preview)
}

/** What a card shows on the board; shared by the card and its drag overlay. */
export function CardBody({ card }: { card: CardType }) {
  const preview = cardPreview(card)
  const hasChecklist = card.checklist_total > 0
  const complete = hasChecklist && card.checklist_done === card.checklist_total
  const pct = hasChecklist ? Math.round((100 * card.checklist_done) / card.checklist_total) : 0

  return (
    <>
      <div className="flex items-start gap-2">
        {card.kind === "canvas" && <CanvasTile size={20} className="mt-px" />}
        <h3 className="min-w-0 flex-1 text-sm leading-[1.4] font-[550] tracking-[-0.005em] text-text">
          {card.title}
          {card.kind === "canvas" && <span className="sr-only"> (canvas)</span>}
        </h3>
        {card.pinned && (
          <Pin size={13} role="img" aria-label="Pinned" className="mt-0.75 shrink-0 fill-brand text-brand" />
        )}
      </div>
      {preview && <p className="line-clamp-2 text-[13px] leading-normal text-text-2">{preview}</p>}
      {hasChecklist && (
        <div aria-hidden="true" className="mt-1 h-0.75 overflow-hidden rounded-full bg-border-subtle">
          <div className={cn("h-full rounded-full", complete ? "bg-success" : "bg-brand")} style={{ width: `${pct}%` }} />
        </div>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        {card.tags?.map((tag) => <TagChip key={tag.id} tag={tag} />)}
        {card.due_date && <DueChip date={card.due_date} />}
        <div className="flex-1" />
        {hasChecklist && (
          <span
            aria-label={`${card.checklist_done} of ${card.checklist_total} checklist items done`}
            className={cn("inline-flex items-center gap-1 text-[11.5px] font-medium", complete ? "text-success" : "text-text-2")}
          >
            <CheckSquare size={12} strokeWidth={2} aria-hidden="true" />
            {card.checklist_done}/{card.checklist_total}
          </span>
        )}
        {!card.due_date && !hasChecklist && <span className="text-xs text-text-3">{relativeTime(card.updated_at)}</span>}
      </div>
    </>
  )
}
