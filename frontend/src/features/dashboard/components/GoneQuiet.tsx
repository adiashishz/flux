import { Clock } from "lucide-react"
import relativeTime from "@/utils/relativeTime"
import type { HomeCard } from "@/types"

/** Open cards nobody has touched for 14+ days, oldest first. Render only when there are some. */
export function GoneQuiet({ cards, onOpen }: { cards: HomeCard[]; onOpen: (card: HomeCard) => void }) {
  return (
    <section
      aria-labelledby="quiet-h"
      className="flex flex-col gap-2 rounded-[14px] border border-warning-border bg-warning-soft px-3.5 pt-3.5 pb-2.5"
    >
      <div className="flex items-center gap-2">
        <Clock size={15} className="text-warning-ink" aria-hidden="true" />
        <h2 id="quiet-h" className="text-sm font-semibold text-warning-ink">
          Gone quiet
        </h2>
      </div>
      <p className="text-[12.5px] leading-[1.45] text-warning-ink/80">Not done, and untouched for 14+ days.</p>
      <ul>
        {cards.map((card) => (
          <li key={card.id} className="flex items-center gap-2.5 border-t border-warning-border py-2">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[13.5px] font-medium text-text">{card.title}</span>
              <span className="truncate text-xs text-warning-ink/80">
                {card.board_title} · {card.column_title} · {relativeTime(card.updated_at)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpen(card)}
              aria-label={`Open ${card.title}`}
              className="shrink-0 rounded-md border border-warning-border bg-surface px-2 py-1 text-[12.5px] font-medium text-warning-ink transition-opacity hover:opacity-85"
            >
              Open
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
