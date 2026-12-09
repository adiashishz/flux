import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Plus } from "lucide-react"
import { useDashboard } from "@/hooks/queries/useDashboard"
import { boardPath, useOpenCard } from "@/hooks/useOpenCard"
import { usePageTitle } from "@/hooks/usePageTitle"
import { useUIStore } from "@/store/ui"
import { cn } from "@/lib/utils"
import { parseISODate } from "@/utils/dueDate"
import { BoardDialog } from "@/features/board/components/BoardDialog"
import { greeting, groupThisWeek, summarySentence } from "./dashboardLogic"
import { StatTiles } from "./components/StatTiles"
import { WhereThingsStand } from "./components/WhereThingsStand"
import { ThisWeek } from "./components/ThisWeek"
import { RecentCards } from "./components/RecentCards"
import { GoneQuiet } from "./components/GoneQuiet"
import { BoardsSection } from "./components/BoardsSection"
import { PlanWeekMenu } from "./components/PlanWeekMenu"
import type { DashboardBoard } from "@/types"

/** Dashboard: what needs attention and every board at a glance. DATA OWNER — one request (GET /dashboard/). */
export function DashboardPage() {
  usePageTitle("Dashboard")
  const { data, isLoading, isError } = useDashboard()
  const navigate = useNavigate()
  const openCard = useOpenCard()
  const setAiPanelOpen = useUIStore((s) => s.setAiPanelOpen)
  const sidebarOpen = useUIStore((s) => s.sidebarOpen)
  const [newBoardOpen, setNewBoardOpen] = useState(false)

  const now = new Date()
  const today = (data && parseISODate(data.today)) || now
  const groups = useMemo(() => (data ? groupThisWeek(data.due, today) : []), [data])
  const openBoard = (board: DashboardBoard) => navigate(boardPath(board.id, board.workspace_id))

  function planWeek(board: DashboardBoard) {
    openBoard(board)
    setAiPanelOpen(true)
  }

  return (
    <div className="h-full overflow-y-auto bg-bg">
      <div className={cn("mx-auto flex w-full max-w-[1200px] flex-col gap-7 pt-12 pb-16", sidebarOpen ? "px-10" : "px-16")}>
        <header className="flex flex-wrap items-end gap-4">
          <div className="flex min-w-60 flex-1 flex-col gap-2">
            <span className="text-[13px] font-medium text-text-3">
              {today.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
            </span>
            <h1 className="text-[34px] leading-[1.15] font-[650] tracking-[-0.028em] text-text">{greeting(now)}</h1>
            <p className="mt-0.5 min-h-6 max-w-160 text-base leading-[1.55] text-text-2">
              {data &&
                summarySentence(data.summary).map((part, i) => (
                  <span
                    key={i}
                    className={cn(
                      part.emphasis === "strong" && "font-semibold text-text",
                      part.emphasis === "warning" && "font-semibold text-warning-ink"
                    )}
                  >
                    {part.text}
                  </span>
                ))}
            </p>
          </div>
          {data && <PlanWeekMenu boards={data.boards} onPick={planWeek} />}
          <button
            onClick={() => setNewBoardOpen(true)}
            className="flex h-8.5 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-[13px] font-medium text-on-ink transition-opacity hover:opacity-90"
          >
            <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
            New board
          </button>
        </header>

        {isError && <p className="text-sm text-danger">Could not load the dashboard. Is the API running?</p>}
        {isLoading && <DashboardSkeleton />}

        {data && data.boards.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-[14px] border border-dashed border-border-strong px-6 py-14 text-center">
            <p className="text-[15px] font-medium text-text">No boards yet</p>
            <p className="max-w-sm text-[13px] text-text-2">Boards hold columns of cards, and every card can grow into a full note.</p>
            <button
              onClick={() => setNewBoardOpen(true)}
              className="mt-1 flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-[13px] font-medium text-text hover:bg-hover"
            >
              <Plus size={14} aria-hidden="true" /> Create a board
            </button>
          </div>
        )}

        {data && data.boards.length > 0 && (
          <>
            <StatTiles totals={data.totals} />
            <div className="flex flex-wrap items-start gap-7">
              <div className="min-w-0 flex-[999_1_480px]">
                <ThisWeek groups={groups} onOpen={openCard} />
              </div>
              <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-7">
                <RecentCards cards={data.recent} onOpen={openCard} />
                {data.quiet.length > 0 && <GoneQuiet cards={data.quiet} onOpen={openCard} />}
              </div>
            </div>
            <WhereThingsStand groups={data.groups} />
            <BoardsSection boards={data.boards} onOpenBoard={openBoard} onNewBoard={() => setNewBoardOpen(true)} />
          </>
        )}
      </div>

      <BoardDialog open={newBoardOpen} onClose={() => setNewBoardOpen(false)} />
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-7">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-[14px] border border-border bg-surface" />
        ))}
      </div>
      <div className="flex flex-wrap gap-7">
        <div className="h-72 flex-[999_1_480px] animate-pulse rounded-[14px] border border-border bg-surface" />
        <div className="h-72 flex-[1_1_280px] animate-pulse rounded-[14px] border border-border bg-surface" />
      </div>
    </div>
  )
}
