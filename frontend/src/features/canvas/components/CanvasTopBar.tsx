import { useState } from "react"
import { ChevronLeft, Download, FileImage, FileText, Sparkles } from "lucide-react"
import { cn } from "@/lib/utils"
import { CanvasTile } from "@/components/common/CanvasTile"
import { InlineRenameInput } from "@/components/common/InlineRenameInput"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { CardActions } from "@/features/card/components/CardActions"
import { SaveIndicator, StatusMenu, type SaveState } from "@/features/editor/components/CardHeaderParts"
import type { BoardDetail, CardDetail } from "@/types"
import type { ExportFormat } from "../export"

const outlineButton =
  "flex h-[30px] items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-[13px] font-medium text-text transition-colors hover:bg-hover disabled:opacity-50 disabled:hover:bg-surface [&_svg]:size-[14px]"

/** Back to the board · canvas title · status · Saved · Diagram with AI · Export · Notes · ⋯ */
export function CanvasTopBar({
  card,
  board,
  boardId,
  saveState,
  moving,
  aiReady,
  aiProblem,
  notesOpen,
  onBack,
  onRename,
  onMove,
  onDiagram,
  onExport,
  onNotes,
  beforeDelete,
  onDeleted,
}: {
  card: CardDetail
  board: BoardDetail | undefined
  boardId: string
  saveState: SaveState
  moving: boolean
  aiReady: boolean
  aiProblem: string | null
  notesOpen: boolean
  onBack: () => void
  onRename: (title: string) => void
  onMove: (columnId: string) => void
  onDiagram: () => void
  onExport: (format: ExportFormat) => void
  onNotes: () => void
  beforeDelete: () => void
  onDeleted: () => void
}) {
  const [renaming, setRenaming] = useState(false)

  return (
    <header className="relative z-20 flex h-[52px] shrink-0 flex-wrap items-center gap-1.5 border-b border-border bg-surface px-3.5">
      <button
        type="button"
        onClick={onBack}
        className="flex h-[30px] max-w-[220px] items-center gap-1.5 rounded-md px-2 text-[13px] text-text-2 transition-colors hover:bg-hover hover:text-text"
      >
        <ChevronLeft size={15} aria-hidden="true" className="shrink-0" />
        <span className="truncate">{board?.title ?? "Back"}</span>
      </button>
      <span aria-hidden="true" className="text-text-4">/</span>
      <span className="flex min-w-0 items-center gap-2 px-1 text-sm font-semibold">
        <CanvasTile size={22} />
        {renaming ? (
          <InlineRenameInput
            value={card.title}
            label="Canvas title"
            onCommit={onRename}
            onDone={() => setRenaming(false)}
            className="h-7 w-[260px] text-sm font-semibold"
          />
        ) : (
          <button
            type="button"
            title="Rename"
            onClick={() => setRenaming(true)}
            className="min-w-0 truncate rounded-md px-1 py-0.5 text-left text-text transition-colors hover:bg-hover"
          >
            {card.title}
          </button>
        )}
      </span>
      <StatusMenu card={card} board={board} moving={moving} onMove={onMove} />

      <div className="flex-1" />

      <SaveIndicator state={saveState} />
      <button
        type="button"
        onClick={onDiagram}
        disabled={!aiReady}
        title={aiReady ? "Describe a diagram and add it to the canvas" : (aiProblem ?? "Turn on the AI assistant to use this")}
        className={outlineButton}
      >
        <Sparkles className="text-brand" aria-hidden="true" />
        Diagram with AI
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger className={outlineButton}>
          <Download aria-hidden="true" />
          Export
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={() => onExport("png")}>
            <FileImage />
            PNG image
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onExport("svg")}>
            <FileImage />
            SVG image
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <button
        type="button"
        aria-label="Open card note"
        aria-pressed={notesOpen}
        onClick={onNotes}
        className={cn(
          "flex h-[30px] items-center gap-1.5 rounded-lg px-2.5 text-[13px] transition-colors hover:bg-hover hover:text-text [&_svg]:size-[14px]",
          notesOpen ? "bg-hover text-text" : "text-text-2"
        )}
      >
        <FileText aria-hidden="true" />
        Notes
      </button>
      <CardActions
        card={card}
        boardId={boardId}
        beforeDelete={beforeDelete}
        onDeleted={onDeleted}
        align="end"
        triggerClassName="size-[30px] rounded-md"
      />
    </header>
  )
}
