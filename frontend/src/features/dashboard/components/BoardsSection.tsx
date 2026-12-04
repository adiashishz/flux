import { useMemo, useState } from "react"
import { ArrowDownUp, LayoutGrid, List, Plus } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { BoardRow } from "@/features/board/components/BoardRow"
import { cn } from "@/lib/utils"
import { ALL_TAB, boardTabs, dashboardWorkspace, filterBoards, sortBoards, type SortKey } from "../dashboardLogic"
import { BoardCard } from "./BoardCard"
import { BoardActions } from "@/features/board/components/BoardActions"
import type { DashboardBoard } from "@/types"

type View = "grid" | "list"
const VIEW_KEY = "flux.dashboardView"
const SORT_LABELS: Record<SortKey, string> = { edited: "Last edited", name: "Name" }

function readView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid"
  } catch {
    return "grid"
  }
}

interface BoardsSectionProps {
  boards: DashboardBoard[]
  onOpenBoard: (board: DashboardBoard) => void
  onNewBoard: () => void
}

/** Every board, filtered by workspace tab, sorted, as cards or rows. */
export function BoardsSection({ boards, onOpenBoard, onNewBoard }: BoardsSectionProps) {
  const [tab, setTab] = useState(ALL_TAB)
  const [sort, setSort] = useState<SortKey>("edited")
  const [view, setView] = useState<View>(readView)
  const tabs = useMemo(() => boardTabs(boards), [boards])
  const activeTab = tabs.some((t) => t.key === tab) ? tab : ALL_TAB
  const shown = useMemo(() => sortBoards(filterBoards(boards, activeTab), sort), [boards, activeTab, sort])

  function chooseView(next: View) {
    setView(next)
    try {
      localStorage.setItem(VIEW_KEY, next)
    } catch { /* storage blocked: the choice lasts for this visit */ }
  }

  return (
    <section aria-labelledby="all-h" className="flex flex-col gap-3.5">
      <h2 id="all-h" className="sr-only">All boards</h2>
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Filter boards" className="flex flex-1 flex-wrap gap-0.5">
          {tabs.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={t.key === activeTab}
              onClick={() => setTab(t.key)}
              className={cn(
                "flex h-7.5 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-medium transition-colors",
                t.key === activeTab ? "bg-hover text-text" : "text-text-2 hover:bg-hover hover:text-text"
              )}
            >
              {t.label}
              <span className="text-xs font-normal text-text-3 tabular-nums">{t.count}</span>
            </button>
          ))}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger className="flex h-7.5 items-center gap-1.5 rounded-[7px] border border-border bg-surface px-2.5 text-[13px] text-text transition-colors hover:bg-hover">
            <ArrowDownUp size={13} aria-hidden="true" />
            {SORT_LABELS[sort]}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as SortKey)}>
              {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                <DropdownMenuRadioItem key={key} value={key}>
                  {SORT_LABELS[key]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <div role="group" aria-label="View" className="flex overflow-hidden rounded-[7px] border border-border">
          {(["grid", "list"] as View[]).map((v) => (
            <button
              key={v}
              aria-label={v === "grid" ? "Grid view" : "List view"}
              aria-pressed={view === v}
              onClick={() => chooseView(v)}
              className={cn(
                "grid h-7 w-8 place-items-center transition-colors",
                v === "list" && "border-l border-border",
                view === v ? "bg-hover text-text" : "bg-surface text-text-3 hover:text-text"
              )}
            >
              {v === "grid" ? <LayoutGrid size={14} /> : <List size={14} />}
            </button>
          ))}
        </div>
      </div>

      {view === "grid" ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5">
          {shown.map((board) => (
            <BoardCard key={board.id} board={board} onOpen={() => onOpenBoard(board)} />
          ))}
          <button
            type="button"
            onClick={onNewBoard}
            className="flex min-h-33 flex-col items-center justify-center gap-2 rounded-[14px] border border-dashed border-border-strong text-[13.5px] text-text-3 transition-colors hover:border-text-3 hover:text-text"
          >
            <Plus size={18} aria-hidden="true" />
            New board
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-[14px] border border-border">
          {shown.map((board) => (
            <BoardRow
              key={board.id}
              board={board}
              subtitle={board.workspace_title ?? "Personal"}
              onOpen={() => onOpenBoard(board)}
              actions={<BoardActions board={board} workspace={dashboardWorkspace(board)} triggerClassName="hover:bg-active" />}
              className="border-t border-border-subtle bg-surface first:border-t-0"
            />
          ))}
          {shown.length === 0 && <p className="bg-surface px-4 py-5 text-sm text-text-3">No boards here yet.</p>}
        </div>
      )}
    </section>
  )
}
