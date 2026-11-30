import { useEffect, useMemo, useState } from "react"
import { ChevronDown, CornerDownLeft, Plus } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useCreateCard } from "@/hooks/queries/useCards"
import { cn } from "@/lib/utils"
import type { HomeBoard } from "@/types"

const STORAGE_KEY = "flux.captureTarget"

interface Target {
  board: HomeBoard
  columnId: string
  columnTitle: string
}

function readStoredColumn(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function storeColumn(columnId: string) {
  try {
    localStorage.setItem(STORAGE_KEY, columnId)
  } catch { /* storage blocked: the default target is fine */ }
}

/** Every open column, board by board (boards arrive most recently active first). */
function targetsOf(boards: HomeBoard[]): Target[] {
  return boards.flatMap((board) =>
    board.columns.filter((c) => !c.is_done).map((c) => ({ board, columnId: c.id, columnTitle: c.title }))
  )
}

interface QuickCaptureProps {
  boards: HomeBoard[]
  onOpenCard: (card: { id: string; board_id: string; workspace_id: string | null }) => void
}

/** "Capture a thought or task…" — adds a card to the chosen column without leaving Home. */
export function QuickCapture({ boards, onOpenCard }: QuickCaptureProps) {
  const targets = useMemo(() => targetsOf(boards), [boards])
  const [columnId, setColumnId] = useState<string | null>(readStoredColumn)
  const target = targets.find((t) => t.columnId === columnId) ?? targets[0]
  const [title, setTitle] = useState("")
  const [added, setAdded] = useState<{ id: string; target: Target } | null>(null)
  const { mutate: createCard, isPending } = useCreateCard(target?.board.id ?? "")

  useEffect(() => {
    if (!added) return
    const timer = setTimeout(() => setAdded(null), 8000)
    return () => clearTimeout(timer)
  }, [added])

  function choose(next: Target) {
    setColumnId(next.columnId)
    storeColumn(next.columnId)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed || !target || isPending) return
    const where = target
    createCard(
      { columnId: where.columnId, title: trimmed },
      {
        onSuccess: (card) => {
          setTitle("")
          setAdded({ id: card.id, target: where })
        },
      }
    )
  }

  if (targets.length === 0) return null

  return (
    <div className="flex flex-col gap-2">
      <form
        onSubmit={submit}
        className="flex h-13 items-center gap-2.5 rounded-xl border border-border-strong bg-surface pr-2 pl-4 shadow-[0_1px_3px_rgba(28,28,26,0.05)] transition-colors focus-within:border-text-3"
      >
        <Plus size={17} className="shrink-0 text-text-3" aria-hidden="true" />
        <label className="flex min-w-0 flex-1">
          <span className="sr-only">Capture a card</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Capture a thought or task…"
            maxLength={500}
            className="min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-text-4"
          />
        </label>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Destination: ${target.board.title}, ${target.columnTitle}. Change`}
            className="flex h-8 max-w-[45%] items-center gap-1.5 rounded-lg border border-border bg-sidebar px-2.5 text-[12.5px] whitespace-nowrap text-text-2 transition-colors hover:text-text"
          >
            <span aria-hidden="true" className="size-2 shrink-0 rounded-[2px] bg-brand" />
            <span className="truncate">
              {target.board.title} · {target.columnTitle}
            </span>
            <ChevronDown size={11} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {boards
              .filter((board) => board.columns.some((c) => !c.is_done))
              .map((board, i) => (
                <DropdownMenuGroup key={board.id}>
                  {i > 0 && <DropdownMenuSeparator />}
                  <DropdownMenuLabel className="truncate">{board.title}</DropdownMenuLabel>
                  {targets
                    .filter((t) => t.board.id === board.id)
                    .map((t) => (
                      <DropdownMenuItem
                        key={t.columnId}
                        onClick={() => choose(t)}
                        className={cn(t.columnId === target.columnId && "font-medium text-text")}
                      >
                        <span className="truncate pl-1">{t.columnTitle}</span>
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuGroup>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          type="submit"
          aria-label="Add card"
          disabled={!title.trim() || isPending}
          className="grid size-8.5 shrink-0 place-items-center rounded-lg bg-ink text-on-ink transition-opacity hover:opacity-90 disabled:opacity-30"
        >
          <CornerDownLeft size={15} strokeWidth={2.2} />
        </button>
      </form>
      <p role="status" className="min-h-5 px-1 text-[13px] text-text-2">
        {added && (
          <>
            Added to {added.target.board.title} · {added.target.columnTitle}.{" "}
            <button
              type="button"
              onClick={() =>
                onOpenCard({ id: added.id, board_id: added.target.board.id, workspace_id: added.target.board.workspace_id })
              }
              className="font-medium text-brand-ink underline-offset-2 hover:underline"
            >
              Open
            </button>
          </>
        )}
      </p>
    </div>
  )
}
