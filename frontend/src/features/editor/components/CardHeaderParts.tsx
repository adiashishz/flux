import { Check, ChevronDown, Pin } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { BoardDetail, CardDetail } from "@/types"

/** Header pieces shared by the note panel and the canvas page. */

export type SaveState = "saving" | "saved" | "error"

/** The card's column, shown as a status pill. Picking another column moves the card to its end. */
export function StatusMenu({
  card,
  board,
  moving,
  onMove,
}: {
  card: CardDetail | undefined
  board: BoardDetail | undefined
  moving: boolean
  onMove: (columnId: string) => void
}) {
  if (!card) return null
  const columns = board?.columns ?? []
  const current = columns.find((c) => c.id === card.column_id)
  const label = current?.title ?? card.column_title

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={columns.length === 0 || moving}
        aria-label={`Status: ${label}. Change column`}
        className="inline-flex h-6 min-w-0 items-center gap-1.5 rounded-full bg-brand-soft px-2 text-[12.5px] font-medium text-brand-ink transition-opacity hover:opacity-85 disabled:opacity-60"
      >
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-brand" />
        <span className="truncate">{label}</span>
        <ChevronDown size={11} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        <DropdownMenuRadioGroup value={card.column_id} onValueChange={(value) => onMove(value as string)}>
          {columns.map((column) => (
            <DropdownMenuRadioItem key={column.id} value={column.id}>
              <span className="truncate">{column.title}</span>
              <span className="ml-auto text-xs text-text-3">{column.cards.length}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function SaveIndicator({ state }: { state: SaveState }) {
  return (
    <span role="status" className="mr-1.5 inline-flex items-center gap-1.5 text-[12.5px] text-text-3">
      {state === "saved" && <Check size={13} strokeWidth={2.2} className="text-success" aria-hidden="true" />}
      {state === "saving" ? "Saving…" : state === "error" ? <span className="text-danger">Couldn't save</span> : "Saved"}
    </span>
  )
}

export function PinButton({ pinned, onClick }: { pinned: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={pinned}
      aria-label={pinned ? "Unpin" : "Pin to sidebar"}
      title={pinned ? "Unpin" : "Pin to sidebar"}
      className={cn(
        "grid size-7.5 place-items-center rounded-md transition-colors",
        pinned ? "bg-brand-soft text-brand hover:opacity-85" : "text-text-3 hover:bg-hover hover:text-text"
      )}
    >
      <Pin size={15} className={cn(pinned && "fill-current")} />
    </button>
  )
}

export function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-7.5 place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text"
    >
      {children}
    </button>
  )
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-border px-1 text-[11px] text-text-3">{children}</kbd>
}
