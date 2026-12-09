import { useEffect, useMemo, useState } from "react"
import { ChevronDown, CornerDownLeft, FileText, Plus, X } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useCreateCard } from "@/hooks/queries/useCards"
import { useCreateNote } from "@/hooks/queries/useNotes"
import { cn } from "@/lib/utils"
import type { HomeBoard } from "@/types"

/** Where a capture goes: a new standalone note, or a card at the end of a board's column. */
type Target = { kind: "note" } | { kind: "column"; board: HomeBoard; columnId: string; columnTitle: string }

const NOTE = "note"

/** Every open column, board by board (boards arrive most recently active first). */
function columnTargets(boards: HomeBoard[]): Target[] {
  return boards.flatMap((board) =>
    board.columns
      .filter((c) => !c.is_done)
      .map((c) => ({ kind: "column" as const, board, columnId: c.id, columnTitle: c.title }))
  )
}

const targetKey = (t: Target) => (t.kind === "note" ? NOTE : t.columnId)
const targetLabel = (t: Target) => (t.kind === "note" ? "Note" : `${t.board.title} · ${t.columnTitle}`)

interface QuickCaptureProps {
  boards: HomeBoard[]
  onOpenCard: (card: { id: string; board_id: string | null; workspace_id: string | null }) => void
}

/**
 * "Capture a thought or task…": adds a standalone note or a card to a column without leaving Home.
 * Nothing is chosen up front; the choice then stays for the rest of the visit. Pressing Enter before
 * choosing opens the menu, and picking a destination adds the capture there.
 */
export function QuickCapture({ boards, onOpenCard }: QuickCaptureProps) {
  const columns = useMemo(() => columnTargets(boards), [boards])
  const [choice, setChoice] = useState<string | null>(null)
  const target: Target | null =
    choice === NOTE ? { kind: "note" } : (columns.find((t) => targetKey(t) === choice) ?? null)
  const [title, setTitle] = useState("")
  const [menuOpen, setMenuOpen] = useState(false)
  const [addOnChoose, setAddOnChoose] = useState(false)
  const [added, setAdded] = useState<{ id: string; target: Target } | null>(null)
  const { mutate: createCard, isPending: creatingCard } = useCreateCard(
    target?.kind === "column" ? target.board.id : ""
  )
  const { mutate: createNote, isPending: creatingNote } = useCreateNote()
  const pending = creatingCard || creatingNote

  useEffect(() => {
    if (!added) return
    const timer = setTimeout(() => setAdded(null), 8000)
    return () => clearTimeout(timer)
  }, [added])

  function add(where: Target) {
    const trimmed = title.trim()
    if (!trimmed || pending) return
    const done = { onSuccess: (card: { id: string }) => {
      setTitle("")
      setAdded({ id: card.id, target: where })
    } }
    if (where.kind === "note") createNote(trimmed, done)
    else createCard({ columnId: where.columnId, title: trimmed }, done)
  }

  function choose(next: Target) {
    setChoice(targetKey(next))
    if (addOnChoose) add(next)
    setAddOnChoose(false)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    if (target) add(target)
    else {
      setAddOnChoose(true)
      setMenuOpen(true)
    }
  }

  function openAdded() {
    if (!added) return
    const where = added.target
    onOpenCard(
      where.kind === "note"
        ? { id: added.id, board_id: null, workspace_id: null }
        : { id: added.id, board_id: where.board.id, workspace_id: where.board.workspace_id }
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <form
        onSubmit={submit}
        className="flex h-13 items-center gap-2.5 rounded-xl border border-border-strong bg-surface pr-2 pl-4 shadow-[0_1px_3px_rgba(28,28,26,0.05)] transition-colors focus-within:border-text-3"
      >
        <Plus size={17} className="shrink-0 text-text-3" aria-hidden="true" />
        <label className="flex min-w-0 flex-1">
          <span className="sr-only">Capture a note or card</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Capture a thought or task…"
            maxLength={500}
            className="min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-text-4"
          />
        </label>
        <DropdownMenu
          open={menuOpen}
          onOpenChange={(open) => {
            setMenuOpen(open)
            if (!open) setAddOnChoose(false)
          }}
        >
          <DropdownMenuTrigger
            aria-label={target ? `Destination: ${targetLabel(target)}. Change` : "Choose where to add it"}
            className={cn(
              "flex h-8 max-w-[45%] items-center gap-1.5 rounded-lg border border-border bg-sidebar px-2.5 text-[12.5px] whitespace-nowrap transition-colors hover:text-text",
              target ? "text-text-2" : "text-text-3"
            )}
          >
            {target?.kind === "note" && <FileText size={13} aria-hidden="true" className="shrink-0" />}
            {target?.kind === "column" && <span aria-hidden="true" className="size-2 shrink-0 rounded-[2px] bg-brand" />}
            <span className="truncate">{target ? targetLabel(target) : "Add to…"}</span>
            <ChevronDown size={11} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-96 w-64 overflow-y-auto">
            <DropdownMenuGroup>
              <DropdownMenuItem
                onClick={() => choose({ kind: "note" })}
                className={cn(choice === NOTE && "font-medium text-text")}
              >
                <FileText aria-hidden="true" />
                New note
              </DropdownMenuItem>
            </DropdownMenuGroup>
            {columns.length > 0 && (
              <DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Boards</DropdownMenuLabel>
                {/* One row per board; its open columns open beside it, so the list stays short as boards grow. */}
                {boards
                  .filter((board) => board.columns.some((c) => !c.is_done))
                  .map((board) => {
                    const boardColumns = columns.filter((t) => t.kind === "column" && t.board.id === board.id)
                    const current = target?.kind === "column" && target.board.id === board.id
                    return (
                      <DropdownMenuSub key={board.id}>
                        <DropdownMenuSubTrigger className={cn("min-w-0", current && "font-medium text-text")}>
                          <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
                            <span className="truncate">{board.title}</span>
                            <span className="shrink-0 text-xs text-text-3">{board.workspace_title ?? "Personal"}</span>
                          </span>
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent side="left" className="max-h-80 w-52 overflow-y-auto">
                          <DropdownMenuLabel className="truncate">{board.title}</DropdownMenuLabel>
                          {boardColumns.map((t) => (
                            <DropdownMenuItem
                              key={targetKey(t)}
                              onClick={() => choose(t)}
                              className={cn(targetKey(t) === choice && "font-medium text-text")}
                            >
                              <span className="truncate">{t.kind === "column" && t.columnTitle}</span>
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                    )
                  })}
              </DropdownMenuGroup>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        {target && (
          <button
            type="button"
            onClick={() => setChoice(null)}
            aria-label="Clear destination"
            title="Clear destination"
            className="-ml-1.5 grid size-7 shrink-0 place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text"
          >
            <X size={14} />
          </button>
        )}
        <button
          type="submit"
          aria-label={target ? `Add to ${targetLabel(target)}` : "Add"}
          disabled={!title.trim() || pending}
          className="grid size-8.5 shrink-0 place-items-center rounded-lg bg-ink text-on-ink transition-opacity hover:opacity-90 disabled:opacity-30"
        >
          <CornerDownLeft size={15} strokeWidth={2.2} />
        </button>
      </form>
      <p role="status" className="min-h-5 px-1 text-[13px] text-text-2">
        {added && (
          <>
            {added.target.kind === "note" ? "Added to Notes." : `Added to ${targetLabel(added.target)}.`}{" "}
            <button
              type="button"
              onClick={openAdded}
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
