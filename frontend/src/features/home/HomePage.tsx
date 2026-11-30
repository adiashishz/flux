import { useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { ArrowRight, Clock, Plus } from "lucide-react"
import { useHome } from "@/hooks/queries/useHome"
import { boardPath, useOpenCard } from "@/hooks/useOpenCard"
import { usePageTitle } from "@/hooks/usePageTitle"
import { useUIStore } from "@/store/ui"
import { cn } from "@/lib/utils"
import relativeTime from "@/utils/relativeTime"
import { parseISODate } from "@/utils/dueDate"
import { BoardRow } from "@/features/board/components/BoardRow"
import { CreateBoardDialog } from "@/features/board/components/CreateBoardDialog"
import { QuickCapture } from "./components/QuickCapture"
import { ThisWeek } from "./components/ThisWeek"
import { greeting, groupThisWeek, summarySentence } from "./homeLogic"
import type { HomeCard } from "@/types"

const BOARD_LIMIT = 6

/** Home — today. DATA OWNER: one request (GET /home/) feeds every section. */
export function HomePage() {
  usePageTitle("Home")
  const { data, isLoading, isError } = useHome()
  const openCard = useOpenCard()
  const navigate = useNavigate()
  const sidebarOpen = useUIStore((s) => s.sidebarOpen)
  const [newBoardOpen, setNewBoardOpen] = useState(false)

  const now = new Date()
  const today = (data && parseISODate(data.today)) || now
  const groups = useMemo(() => (data ? groupThisWeek(data.this_week, today) : []), [data])

  return (
    <div className="h-full overflow-y-auto bg-bg">
      <div className={cn("mx-auto flex w-full max-w-[1120px] flex-col gap-7 pt-14 pb-16", sidebarOpen ? "px-10" : "px-16")}>
        <header className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-text-3">
            {today.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
          </span>
          <h1 className="text-[34px] leading-[1.15] font-[650] tracking-[-0.028em] text-text">{greeting(now)}</h1>
          <p className="mt-0.5 max-w-160 min-h-6 text-base leading-[1.55] text-text-2">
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
        </header>

        {isError && <p className="text-sm text-danger">Could not load Home. Is the API running?</p>}

        {isLoading && <HomeSkeleton />}

        {data && (
          <>
            <QuickCapture boards={data.boards} onOpenCard={openCard} />

            <div className="flex flex-wrap items-start gap-7">
              {/* Left */}
              <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-7">
                <ThisWeek groups={groups} onOpen={openCard} />

                <section aria-labelledby="boards-h" className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2">
                    <h2 id="boards-h" className="flex-1 text-[15px] font-semibold tracking-[-0.01em] text-text">
                      Boards
                    </h2>
                    <Link
                      to="/dashboard"
                      className="flex h-7.5 items-center gap-1 rounded-md px-2 text-[13px] text-text-2 transition-colors hover:bg-hover hover:text-text"
                    >
                      Dashboard <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                    <button
                      onClick={() => setNewBoardOpen(true)}
                      className="flex h-7.5 items-center gap-1.5 rounded-lg bg-ink px-3 text-[13px] font-medium text-on-ink transition-opacity hover:opacity-90"
                    >
                      <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
                      New board
                    </button>
                  </div>
                  {data.boards.length === 0 ? (
                    <p className="rounded-[14px] border border-dashed border-border-strong px-4 py-6 text-sm text-text-3">
                      No boards yet.
                    </p>
                  ) : (
                    <div className="overflow-hidden rounded-[14px] border border-border">
                      {data.boards.slice(0, BOARD_LIMIT).map((board) => (
                        <BoardRow
                          key={board.id}
                          board={board}
                          subtitle={board.workspace_title ?? "Personal"}
                          onOpen={() => navigate(boardPath(board.id, board.workspace_id))}
                          className="border-t border-border-subtle bg-surface first:border-t-0"
                        />
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Right */}
              <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-7">
                <section aria-labelledby="recent-h" className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2">
                    <span aria-hidden="true" className="size-2 rounded-full bg-brand" />
                    <h2 id="recent-h" className="flex-1 text-[15px] font-semibold tracking-[-0.01em] text-text">
                      In progress
                    </h2>
                    <span className="text-[12.5px] text-text-3">recently edited</span>
                  </div>
                  {data.recent.length === 0 ? (
                    <p className="px-2.5 text-sm text-text-3">Nothing open.</p>
                  ) : (
                    <ul className="flex flex-col gap-0.5">
                      {data.recent.map((card) => (
                        <li key={card.id}>
                          <CardLink card={card} onOpen={openCard} meta={`${card.board_title} · ${relativeTime(card.updated_at)}`} />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {data.quiet.length > 0 && (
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
                      {data.quiet.map((card) => (
                        <li key={card.id} className="flex items-center gap-2.5 border-t border-warning-border py-2">
                          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="truncate text-[13.5px] font-medium text-text">{card.title}</span>
                            <span className="truncate text-xs text-warning-ink/80">
                              {card.board_title} · {card.column_title} · {relativeTime(card.updated_at)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => openCard(card)}
                            aria-label={`Open ${card.title}`}
                            className="shrink-0 rounded-md border border-warning-border bg-surface px-2 py-1 text-[12.5px] font-medium text-warning-ink transition-opacity hover:opacity-85"
                          >
                            Open
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <CreateBoardDialog open={newBoardOpen} onClose={() => setNewBoardOpen(false)} />
    </div>
  )
}

function CardLink({ card, meta, onOpen }: { card: HomeCard; meta: string; onOpen: (card: HomeCard) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(card)}
      className="flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-hover"
    >
      <span className="text-[13.5px] leading-[1.4] font-medium text-text">{card.title}</span>
      <span className="text-xs text-text-3">{meta}</span>
    </button>
  )
}

function HomeSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-7">
      <div className="h-13 animate-pulse rounded-xl border border-border bg-surface" />
      <div className="flex flex-wrap gap-7">
        <div className="h-72 flex-[999_1_480px] animate-pulse rounded-[14px] border border-border bg-surface" />
        <div className="h-72 flex-[1_1_280px] animate-pulse rounded-[14px] border border-border bg-surface" />
      </div>
    </div>
  )
}
