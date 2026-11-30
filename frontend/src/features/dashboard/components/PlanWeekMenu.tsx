import { Sparkles } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuGroup,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { DashboardBoard } from "@/types"

/** Plan my week runs on one board: pick it here, and it opens with the Ask AI panel. */
export function PlanWeekMenu({ boards, onPick }: { boards: DashboardBoard[]; onPick: (board: DashboardBoard) => void }) {
  const open = boards.filter((b) => b.card_count > b.done_count)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={open.length === 0}
        className="flex h-8.5 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-[13px] font-medium text-text transition-colors hover:bg-hover disabled:opacity-50"
      >
        <Sparkles size={14} className="text-brand" aria-hidden="true" />
        Plan my week
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Plan which board?</DropdownMenuLabel>
          {open.map((board) => (
            <DropdownMenuItem key={board.id} onClick={() => onPick(board)}>
              <span className="truncate">{board.title}</span>
              <span className="ml-auto text-xs text-text-3">{board.workspace_title ?? "Personal"}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
