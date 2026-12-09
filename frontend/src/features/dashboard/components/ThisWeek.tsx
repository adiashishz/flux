import { CheckSquare } from "lucide-react"
import { DueChip } from "@/features/card/components/DueChip"
import { cn } from "@/lib/utils"
import type { HomeCard } from "@/types"
import type { DayGroup } from "../dashboardLogic"

interface ThisWeekProps {
  groups: DayGroup[]
  onOpen: (card: HomeCard) => void
}

/** Open cards due this week across every board, grouped by day. */
export function ThisWeek({ groups, onOpen }: ThisWeekProps) {
  return (
    <section
      aria-labelledby="week-h"
      className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-[0_1px_2px_rgba(28,28,26,0.04)]"
    >
      <div className="flex items-center gap-2.5 px-4.5 pt-4 pb-3">
        <h2 id="week-h" className="text-[15px] font-semibold tracking-[-0.01em] text-text">
          This week
        </h2>
        <span className="text-[12.5px] text-text-3">by due date, all boards</span>
      </div>

      {groups.length === 0 ? (
        <p className="border-t border-border-subtle px-4.5 py-6 text-sm text-text-3">
          Nothing due this week. Set due dates from a card's note to see them here.
        </p>
      ) : (
        groups.map((group) => (
          <div
            key={group.key}
            className={cn(
              "grid grid-cols-[76px_minmax(0,1fr)] gap-3 border-t border-border-subtle px-4.5 py-3",
              group.tone === "today" && "bg-brand-soft/40"
            )}
          >
            <div className="flex flex-col gap-px pt-px">
              <span
                className={cn(
                  "text-[13px] font-semibold",
                  group.tone === "today" ? "text-brand-ink" : group.tone === "overdue" ? "text-danger-ink" : "text-text"
                )}
              >
                {group.label}
              </span>
              {group.date && <span className="text-xs text-text-3">{group.date}</span>}
            </div>
            <ul className="flex flex-col gap-2">
              {group.cards.map((card) => (
                <li key={card.id} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.75 size-3.75 shrink-0 rounded-full border-[1.5px]",
                      group.tone === "today" ? "border-brand" : group.tone === "overdue" ? "border-danger" : "border-text-4"
                    )}
                  />
                  <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <button
                      type="button"
                      onClick={() => onOpen(card)}
                      className="text-left text-sm font-medium text-text hover:underline hover:underline-offset-2"
                    >
                      {card.title}
                    </button>
                    <span className="text-xs text-text-3">
                      {card.board_title} · {card.column_title}
                    </span>
                  </div>
                  {group.tone === "overdue" && card.due_date && <DueChip date={card.due_date} className="shrink-0" />}
                  {card.checklist_total > 0 && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-medium text-text-2">
                      <CheckSquare size={12} aria-hidden="true" />
                      {card.checklist_done}/{card.checklist_total}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  )
}
