import { forwardRef } from "react"
import { Kanban } from "lucide-react"
import { cn } from "@/lib/utils"
import relativeTime from "@/utils/relativeTime"
import { stopUnlessEscape } from "@/components/common/EventBoundary"
import type { Board } from "@/types"

// Decorative tile colours, picked by board id so a board keeps its colour everywhere.
const TONES = [
  { tile: "bg-brand-soft text-brand", bar: "bg-brand" },
  { tile: "bg-success-soft text-success", bar: "bg-success" },
  { tile: "bg-warning-soft text-warning-ink", bar: "bg-warning" },
  { tile: "bg-hover text-text-2", bar: "bg-text-3" },
]

function tone(id: string) {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0
  return TONES[Math.abs(hash) % TONES.length]
}

interface BoardRowProps extends React.HTMLAttributes<HTMLDivElement> {
  board: Board
  /** Shown under the title instead of the description, e.g. the workspace name. */
  subtitle?: string
  /** Trailing controls (e.g. the Edit/Delete menu); clicks inside don't open the board. */
  actions?: React.ReactNode
  onOpen: () => void
  dimmed?: boolean
}

/** One board as a row: title and description, progress bar, last activity. */
export const BoardRow = forwardRef<HTMLDivElement, BoardRowProps>(function BoardRow(
  { board, subtitle, actions, onOpen, dimmed, className, ...rest },
  ref
) {
  const t = tone(board.id)
  const pct = board.card_count ? Math.round((100 * board.done_count) / board.card_count) : 0
  const secondary = subtitle ?? board.description

  return (
    <div
      ref={ref}
      role="link"
      tabIndex={0}
      aria-label={board.title}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen()
      }}
      className={cn(
        "grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 outline-none transition-colors hover:bg-hover focus-visible:bg-hover sm:grid-cols-[minmax(0,1fr)_180px_84px_auto]",
        dimmed && "opacity-40",
        className
      )}
      {...rest}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden="true" className={cn("grid size-7.5 shrink-0 place-items-center rounded-lg", t.tile)}>
          <Kanban size={15} />
        </span>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-[550] text-text">{board.title}</span>
          {secondary && <span className="truncate text-[12.5px] text-text-3">{secondary}</span>}
        </div>
      </div>

      <div className="hidden flex-col gap-1.25 sm:flex">
        {board.card_count > 0 ? (
          <>
            <div aria-hidden="true" className="h-1.25 overflow-hidden rounded-full bg-border-subtle">
              <div className={cn("h-full rounded-full", t.bar)} style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs text-text-3">
              {board.done_count} of {board.card_count} done
            </span>
          </>
        ) : (
          <span className="text-xs text-text-4">No cards yet</span>
        )}
      </div>

      <span className="hidden text-right text-xs text-text-3 sm:block">
        {board.last_activity_at ? relativeTime(board.last_activity_at) : "—"}
      </span>

      <div
        className="flex justify-end"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={stopUnlessEscape}
      >
        {actions}
      </div>
    </div>
  )
})
