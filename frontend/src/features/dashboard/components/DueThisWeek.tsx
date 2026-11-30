import { CalendarDays } from "lucide-react"
import { cn } from "@/lib/utils"
import type { DayGroup } from "@/features/home/homeLogic"
import type { HomeCard } from "@/types"

/** Compact list of open cards due this week, grouped by day. */
export function DueThisWeek({ groups, count, onOpen }: { groups: DayGroup[]; count: number; onOpen: (card: HomeCard) => void }) {
  return (
    <section
      aria-labelledby="due-h"
      className="flex max-h-[420px] min-w-0 flex-[1_1_320px] flex-col gap-1 rounded-[14px] border border-border bg-surface px-2 pt-4.5 pb-2.5"
    >
      <div className="flex items-center gap-2 px-3 pb-1.5">
        <CalendarDays size={15} className="text-text-3" aria-hidden="true" />
        <h2 id="due-h" className="flex-1 text-[15px] font-semibold tracking-[-0.01em] text-text">
          Due this week
        </h2>
        <span className="text-[12.5px] text-text-3 tabular-nums">{count}</span>
      </div>
      {groups.length === 0 && <p className="px-3 py-2 text-sm text-text-3">Nothing due this week.</p>}
      <div className="-mx-2 overflow-y-auto px-2">
      {groups.map((group) => (
        <div key={group.key} className="flex flex-col">
          <span
            className={cn(
              "px-3 pt-2 pb-0.5 text-[11.5px] font-semibold",
              group.tone === "overdue" ? "text-danger-ink" : group.tone === "today" ? "text-brand-ink" : "text-text-2"
            )}
          >
            {group.label}
          </span>
          {group.cards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => onOpen(card)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-left transition-colors hover:bg-hover"
            >
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-text">{card.title}</span>
              <span className="shrink-0 text-xs whitespace-nowrap text-text-3">{card.board_title}</span>
            </button>
          ))}
        </div>
      ))}
      </div>
    </section>
  )
}
