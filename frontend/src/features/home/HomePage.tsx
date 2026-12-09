import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { FileText, Plus } from "lucide-react"
import { useHome } from "@/hooks/queries/useHome"
import { useCreateNote } from "@/hooks/queries/useNotes"
import { boardPath, notePath, useOpenCard } from "@/hooks/useOpenCard"
import { usePageTitle } from "@/hooks/usePageTitle"
import { useUIStore } from "@/store/ui"
import { cn } from "@/lib/utils"
import { BoardRow } from "@/features/board/components/BoardRow"
import { BoardDialog } from "@/features/board/components/BoardDialog"
import { QuickCapture } from "./components/QuickCapture"
import { NoteList } from "./components/NoteList"
import { homeSubtitle } from "./homeLogic"

/** Home: your boards and notes, and a quick capture. The greeting and what's due live on the Dashboard.
 *  DATA OWNER: one request (GET /home/). */
export function HomePage() {
  usePageTitle("Home")
  const { data, isLoading, isError } = useHome()
  const openCard = useOpenCard()
  const navigate = useNavigate()
  const sidebarOpen = useUIStore((s) => s.sidebarOpen)
  const [newBoardOpen, setNewBoardOpen] = useState(false)
  const { mutate: createNote, isPending: creatingNote } = useCreateNote()

  function newNote() {
    createNote(undefined, { onSuccess: (note) => navigate(notePath(note.id)) })
  }

  return (
    <div className="h-full overflow-y-auto bg-bg">
      <div className={cn("mx-auto flex w-full max-w-[1120px] flex-col gap-7 pt-12 pb-16", sidebarOpen ? "px-10" : "px-16")}>
        <header className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-60 flex-1 flex-col gap-1.5">
            <h1 className="text-[34px] leading-[1.15] font-[650] tracking-[-0.028em] text-text">Home</h1>
            <p className="min-h-6 text-[15px] text-text-2">{data && homeSubtitle(data.boards, data.notes.length)}</p>
          </div>
          <button
            onClick={newNote}
            disabled={creatingNote}
            className="flex h-8.5 items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 text-[13px] font-medium text-text transition-colors hover:bg-hover disabled:opacity-60"
          >
            <FileText size={14} aria-hidden="true" />
            New note
          </button>
          <button
            onClick={() => setNewBoardOpen(true)}
            className="flex h-8.5 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-[13px] font-medium text-on-ink transition-opacity hover:opacity-90"
          >
            <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
            New board
          </button>
        </header>

        {isError && <p className="text-sm text-danger">Could not load Home. Is the API running?</p>}

        {isLoading && <HomeSkeleton />}

        {data && (
          <>
            <QuickCapture boards={data.boards} onOpenCard={openCard} />

            <div className="flex flex-wrap items-start gap-7">
              <section aria-labelledby="boards-h" className="flex min-w-0 flex-[999_1_480px] flex-col gap-2.5">
                <div className="flex h-7.5 items-center">
                  <h2 id="boards-h" className="text-[15px] font-semibold tracking-[-0.01em] text-text">
                    Boards
                  </h2>
                </div>
                {data.boards.length === 0 ? (
                  <p className="rounded-[14px] border border-dashed border-border-strong px-4 py-6 text-sm text-text-3">
                    No boards yet.
                  </p>
                ) : (
                  // Scrolls inside the section, so a long board list doesn't push the page down.
                  <div className="max-h-[max(320px,calc(100vh-380px))] overflow-y-auto overscroll-contain rounded-[14px] border border-border">
                    {data.boards.map((board) => (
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

              <div className="min-w-0 flex-[1_1_280px]">
                <NoteList
                  notes={data.notes}
                  onOpen={(note) => openCard({ id: note.id, board_id: null })}
                  onNew={newNote}
                />
              </div>
            </div>
          </>
        )}
      </div>

      <BoardDialog open={newBoardOpen} onClose={() => setNewBoardOpen(false)} />
    </div>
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
