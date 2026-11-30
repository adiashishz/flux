import { CalendarDays, Kanban } from "lucide-react"
import { cn } from "@/lib/utils"
import relativeTime from "@/utils/relativeTime"
import { boardDueChip, boardStatusCounts, percent } from "../dashboardLogic"
import { StatusBar } from "./StatusBar"
import type { DashboardBoard } from "@/types"

const TILES = ["bg-brand-soft text-brand", "bg-success-soft text-success", "bg-warning-soft text-warning-ink", "bg-hover text-text-2"]

/** Tile colour follows the workspace, so a workspace's boards share it. */
function tileTone(key: string) {
  let hash = 0
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0
  return TILES[Math.abs(hash) % TILES.length]
}

/** A board on the dashboard grid: status bar, card count, done %, due chip, last edit. */
export function BoardCard({ board, onOpen }: { board: DashboardBoard; onOpen: () => void }) {
  const chip = boardDueChip(board)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface px-4.5 py-4 text-left shadow-[0_1px_2px_rgba(28,28,26,0.04)] transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={cn("grid size-8.5 shrink-0 place-items-center rounded-[9px]", board.workspace_id ? tileTone(board.workspace_id) : "bg-hover text-text-2")}
        >
          <Kanban size={16} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-text">{board.title}</span>
          <span className="truncate text-[12.5px] text-text-3">{board.workspace_title ?? "Personal"}</span>
        </div>
      </div>
      <StatusBar counts={boardStatusCounts(board)} label={board.title} className="h-1.5" />
      <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-text-2 tabular-nums">
        <span>{board.card_count} {board.card_count === 1 ? "card" : "cards"}</span>
        <span aria-hidden="true" className="text-text-4">·</span>
        <span>{percent(board.done_count, board.card_count)} done</span>
        {chip && (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[11.5px] font-medium",
              chip.tone === "overdue" ? "bg-danger-soft text-danger-ink" : "bg-brand-soft text-brand-ink"
            )}
          >
            <CalendarDays size={11} aria-hidden="true" />
            {chip.label}
          </span>
        )}
        <span className="flex-1" />
        <span className="text-text-3">{board.last_activity_at ? relativeTime(board.last_activity_at) : "No cards yet"}</span>
      </div>
    </button>
  )
}
