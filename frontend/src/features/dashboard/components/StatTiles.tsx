import { AlertCircle } from "lucide-react"
import { percent } from "../dashboardLogic"
import type { DashboardTotals } from "@/types"

function Tile({ label, value, dot, children }: { label: string; value: number; dot?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-[14px] border border-border bg-surface px-4.5 py-4">
      <span className="flex items-center gap-1.75 text-[13px] font-medium text-text-2">
        {dot && <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />}
        {label}
      </span>
      <span className="text-[32px] leading-[1.1] font-[650] tracking-[-0.03em] text-text tabular-nums">{value}</span>
      <span className="text-[12.5px] text-text-3">{children}</span>
    </div>
  )
}

/** The four headline numbers. */
export function StatTiles({ totals }: { totals: DashboardTotals }) {
  return (
    <section aria-label="Overview" className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
      <Tile label="Open cards" value={totals.open}>
        Not done, across {totals.boards} {totals.boards === 1 ? "board" : "boards"}
      </Tile>
      <Tile label="In progress" value={totals.in_progress} dot="bg-status-progress">
        {totals.review} more waiting in review
      </Tile>
      <Tile label="Due this week" value={totals.due_week}>
        {totals.overdue > 0 ? (
          <span className="inline-flex items-center gap-1.25 font-medium text-danger-ink">
            <AlertCircle size={13} aria-hidden="true" />
            {totals.overdue} overdue
          </span>
        ) : (
          "Nothing overdue"
        )}
      </Tile>
      <Tile label="Done" value={totals.done} dot="bg-status-done">
        {percent(totals.done, totals.cards)} of all {totals.cards} cards
      </Tile>
    </section>
  )
}
