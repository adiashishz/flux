import { useEffect, useMemo, useRef, useState } from "react"
import {
  Check,
  CalendarDays,
  CheckSquare,
  Tag as TagIcon,
  Link2,
  ChevronDown,
  ChevronLeft,
  Clock,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pin,
  Trash2,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useUIStore } from "@/store/ui"
import {
  useBacklinks,
  useCard,
  useCardLookup,
  useCreateCard,
  useDeleteCard,
  useMoveCard,
  useUpdateCard,
} from "@/hooks/queries/useCards"
import { useOpenCard } from "@/hooks/useOpenCard"
import * as cardsApi from "@/services/cardsApi"
import { NoteLinkContext } from "./extensions/noteLinkContext"
import type { LinkProvider } from "./extensions/LinkSuggestion"
import { useBoard } from "@/hooks/queries/useBoards"
import { useCurrentBoardId } from "@/hooks/useCurrentBoardId"
import { useDebounce } from "@/hooks/useDebounce"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import formatDate from "@/utils/formatDate"
import { MOD_KEY } from "@/utils/platform"
import { TipTapEditor } from "./components/TipTapEditor"
import { DueDatePicker } from "./components/DueDatePicker"
import { TagPicker } from "@/features/tags/TagPicker"
import { useCreateTag, useTags, useUpdateTag } from "@/hooks/queries/useTags"
import { checklistStats, linkedCardIds, parseNoteJSON, readingMinutes, wordCount, type ChecklistStats } from "./noteStats"
import type { Backlink, BoardDetail, CardDetail } from "@/types"

const SAVE_DELAY_MS = 800

/**
 * The card's note. Always mounted in AppLayout (hard rule 4); it floats over the board in
 * "peek" mode and fills the window in "focus" mode. There is no scrim, so the board stays usable.
 */
export function EditorPanel() {
  const open = useUIStore((s) => s.editorPanelOpen)
  const mode = useUIStore((s) => s.editorMode)
  const setMode = useUIStore((s) => s.setEditorMode)
  const closeEditor = useUIStore((s) => s.closeEditor)
  const selectedCardId = useUIStore((s) => s.selectedCardId)
  const boardId = useCurrentBoardId() ?? ""
  const focus = mode === "focus"
  const [linkedIds, setLinkedIds] = useState<string[]>([])
  const [dueOpen, setDueOpen] = useState(false)

  const { data: card } = useCard(selectedCardId)
  const { data: board } = useBoard(boardId)
  const update = useUpdateCard(boardId)
  const { mutate: updateCard } = update
  const { mutate: deleteCard } = useDeleteCard(boardId)
  const { mutate: moveCard, isPending: moving } = useMoveCard(boardId)
  const { mutateAsync: createCardAsync } = useCreateCard(boardId)
  const openCard = useOpenCard()
  const { data: linkedCards, isLoading: linksLoading } = useCardLookup(linkedIds)
  const { data: backlinks = [] } = useBacklinks(open ? selectedCardId : null)
  const linkCards = useMemo(
    () => (linksLoading ? undefined : new Map((linkedCards ?? []).map((c) => [c.id, c]))),
    [linkedCards, linksLoading]
  )

  /** Search and create for [[ links; a ref so the editor (created once per card) always sees the latest. */
  const linkProvider = useRef<LinkProvider | null>(null)
  linkProvider.current = card
    ? {
        currentCardId: card.id,
        columnTitle: card.column_title,
        search: cardsApi.searchTitles,
        createCard: (title) => createCardAsync({ columnId: card.column_id, title }),
        openDueDate: () => setDueOpen(true),
      }
    : null

  function noteChanged(raw: string) {
    const doc = parseNoteJSON(raw)
    setChecklist(checklistStats(doc))
    setLinkedIds(linkedCardIds(doc))
  }

  const { data: allTags = [] } = useTags()
  const { mutateAsync: createTag } = useCreateTag()
  const { mutate: updateTag } = useUpdateTag()

  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [content, setContent] = useState("")
  const [plainText, setPlainText] = useState("")
  const [checklist, setChecklist] = useState<ChecklistStats>({ done: 0, total: 0 })

  const initialized = useRef(false)
  const savedTitle = useRef("")
  const savedDescription = useRef("")
  const savedContent = useRef("")
  // Latest editor content for the card on screen, so a pending save can be flushed when you switch cards.
  const liveCardId = useRef<string | null>(null)
  const liveContent = useRef("")

  function flushPendingContent() {
    const id = liveCardId.current
    if (!id || !initialized.current || liveContent.current === savedContent.current) return
    savedContent.current = liveContent.current
    updateCard({ id, data: { content_markdown: liveContent.current } })
  }

  // Switching or closing the card: save what was typed in the last 800ms instead of dropping it.
  useEffect(() => {
    if (selectedCardId !== liveCardId.current) {
      flushPendingContent()
      initialized.current = false
      liveCardId.current = null
    }
  }, [selectedCardId])

  useEffect(() => {
    if (!card) return
    initialized.current = false
    liveCardId.current = card.id
    setTitle(card.title)
    setDescription(card.description ?? "")
    setContent(card.content_markdown)
    liveContent.current = card.content_markdown
    savedTitle.current = card.title
    savedDescription.current = card.description ?? ""
    savedContent.current = card.content_markdown
    noteChanged(card.content_markdown)
    const t = setTimeout(() => { initialized.current = true }, 0)
    return () => clearTimeout(t)
  }, [card?.id])

  const debouncedContent = useDebounce(content, SAVE_DELAY_MS)

  useEffect(() => {
    if (!initialized.current || !card) return
    if (debouncedContent === savedContent.current) return
    savedContent.current = debouncedContent
    // The server derives the preview and checklist counts from the note.
    updateCard({ id: card.id, data: { content_markdown: debouncedContent } })
  }, [debouncedContent])

  function handleContentChange(json: string, text: string) {
    liveContent.current = json
    setContent(json)
    setPlainText(text)
    noteChanged(json)
  }

  function handleContentLoad(json: string, text: string) {
    setPlainText(text)
    noteChanged(json)
  }

  function commitTitle() {
    if (!card) return
    const trimmed = title.trim()
    if (!trimmed || trimmed === savedTitle.current) {
      setTitle(savedTitle.current)
      return
    }
    savedTitle.current = trimmed
    updateCard({ id: card.id, data: { title: trimmed } })
  }

  function commitDescription() {
    if (!card) return
    const trimmed = description.trim()
    if (trimmed === savedDescription.current) return
    savedDescription.current = trimmed
    updateCard({ id: card.id, data: { description: trimmed } })
  }

  function fieldKeyDown(commit: () => void, reset: () => void) {
    return (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.nativeEvent.isComposing) return
      if (e.key === "Enter") {
        commit()
        e.currentTarget.blur()
      }
      if (e.key === "Escape") {
        e.stopPropagation() // revert the field, don't close the panel
        reset()
        e.currentTarget.blur()
      }
    }
  }

  function handleDueDate(due_date: string | null) {
    if (card) updateCard({ id: card.id, data: { due_date } })
  }

  function handleTags(tag_ids: string[]) {
    if (card) updateCard({ id: card.id, data: { tag_ids } })
  }

  function handlePin() {
    if (card) updateCard({ id: card.id, data: { pinned: !card.pinned } })
  }

  function handleDelete() {
    if (!card) return
    initialized.current = false // nothing left to save
    deleteCard(card.id, { onSuccess: closeEditor })
  }

  function handleMove(columnId: string) {
    if (!card || !board || columnId === card.column_id) return
    const destination = board.columns.find((c) => c.id === columnId)
    if (!destination) return
    moveCard({
      id: card.id,
      payload: {
        source_column_id: card.column_id,
        destination_column_id: destination.id,
        destination_index: destination.cards.length,
      },
    })
  }

  // Esc: focus → peek → closed. Cmd/Ctrl+Shift+F toggles focus mode.
  useEffect(() => {
    if (!open) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || useUIStore.getState().searchOpen) return
      const target = e.target as HTMLElement | null
      if (target?.closest('[role="menu"], [role="dialog"], [role="listbox"]')) return
      const state = useUIStore.getState()
      if (e.key === "Escape") {
        if (state.editorMode === "focus") state.setEditorMode("peek")
        else state.closeEditor()
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault()
        state.setEditorMode(state.editorMode === "focus" ? "peek" : "focus")
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open])

  const words = useMemo(() => wordCount(plainText), [plainText])
  const saveState: SaveState = update.isError
    ? "error"
    : update.isPending || content !== savedContent.current
      ? "saving"
      : "saved"

  const headerProps = { card, board, saveState, moving, onMove: handleMove, onDelete: handleDelete, onPin: handlePin }

  return (
    <aside
      aria-label="Card note"
      aria-hidden={!open}
      inert={!open}
      className={cn(
        "fixed flex flex-col overflow-hidden bg-surface text-text transition-transform duration-200 ease-out",
        focus
          ? "inset-0 z-40 bg-bg"
          : "top-2.5 right-2.5 bottom-2.5 z-30 w-[min(760px,calc(100%-20px))] rounded-[14px] border border-border shadow-[0_24px_60px_rgba(28,28,26,0.18),0_4px_12px_rgba(28,28,26,0.06)]",
        !open && "pointer-events-none translate-x-[calc(100%+24px)] shadow-none"
      )}
    >
      {focus ? (
        <FocusHeader {...headerProps} onExit={() => setMode("peek")} />
      ) : (
        <PeekHeader {...headerProps} onFocus={() => setMode("focus")} onClose={closeEditor} />
      )}

      <div className="flex-1 overflow-y-auto">
        {card ? (
          <article
            className={cn(
              "mx-auto w-full px-8",
              focus ? "max-w-[720px] pt-14 pb-28" : "max-w-[600px] pt-11 pb-20"
            )}
          >
            <input
              value={title}
              aria-label="Card title"
              onChange={(e) => setTitle(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={fieldKeyDown(commitTitle, () => setTitle(savedTitle.current))}
              placeholder="Untitled"
              className={cn(
                "w-full bg-transparent leading-[1.15] font-[650] text-text outline-none placeholder:text-text-4",
                focus ? "text-[42px] tracking-[-0.032em]" : "text-[34px] tracking-[-0.028em]"
              )}
            />
            <input
              value={description}
              aria-label="Short description"
              onChange={(e) => setDescription(e.target.value)}
              onBlur={commitDescription}
              onKeyDown={fieldKeyDown(commitDescription, () => setDescription(savedDescription.current))}
              placeholder="Add a short description…"
              className="mt-1.5 w-full bg-transparent text-[15px] text-text-2 outline-none placeholder:text-text-4"
            />

            <Properties
              card={card}
              checklist={checklist}
              onDueDateChange={handleDueDate}
              dueOpen={dueOpen}
              onDueOpenChange={setDueOpen}
              tagPicker={
                <TagPicker
                  allTags={allTags}
                  selected={card.tags ?? []}
                  onChange={handleTags}
                  onCreate={(name) => createTag({ name })}
                  onRecolor={(tag, color) => updateTag({ id: tag.id, data: { color } })}
                />
              }
            />
            <hr className="mt-6 mb-6.5 border-0 border-t border-border-subtle" />

            <div className={focus ? "text-[17px] leading-[1.75]" : "text-base leading-[1.7]"}>
<NoteLinkContext.Provider value={{ cards: linkCards, onOpen: openCard }}>
                <TipTapEditor
                  key={card.id}
                  value={card.content_markdown}
                  onChange={handleContentChange}
                  onLoad={handleContentLoad}
                  linkProvider={linkProvider}
                />
              </NoteLinkContext.Provider>
            </div>

            {backlinks.length > 0 && <Backlinks items={backlinks} targetTitle={card.title} onOpen={openCard} />}
          </article>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-text-3">
            {selectedCardId ? "Loading…" : "Select a card to view"}
          </div>
        )}
      </div>

      {card && !focus && (
        <div className="flex h-9 shrink-0 items-center gap-3.5 border-t border-border-subtle px-5 text-xs text-text-3">
          <span>{words} {words === 1 ? "word" : "words"}</span>
          <span>Created {formatDate(card.created_at)}</span>
          <div className="flex-1" />
          <span>
            <Kbd>Esc</Kbd> to close
          </span>
        </div>
      )}

      {card && focus && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-4">
          <div className="flex items-center gap-3.5 rounded-full border border-border bg-sidebar/95 px-3.5 py-1.5 text-xs text-text-3 backdrop-blur-sm">
            <span>{words} {words === 1 ? "word" : "words"}</span>
            <span>~{readingMinutes(words)} min read</span>
            <span><Kbd>[[</Kbd> link a note</span>
            <span><Kbd>{MOD_KEY}⇧F</Kbd> exit focus</span>
          </div>
        </div>
      )}
    </aside>
  )
}

type SaveState = "saving" | "saved" | "error"

interface HeaderProps {
  card: CardDetail | undefined
  board: BoardDetail | undefined
  saveState: SaveState
  moving: boolean
  onMove: (columnId: string) => void
  onDelete: () => void
  onPin: () => void
}

function PeekHeader({ onFocus, onClose, ...props }: HeaderProps & { onFocus: () => void; onClose: () => void }) {
  const { card, board } = props
  return (
    <div className="flex h-12 shrink-0 items-center gap-1 border-b border-border-subtle pr-3 pl-4">
      <nav aria-label="Location" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] text-text-3">
        {board && <span className="truncate">{board.title}</span>}
        {board && card && <span aria-hidden="true" className="text-text-4">/</span>}
        {card && <StatusMenu {...props} />}
      </nav>
      {card && <SaveIndicator state={props.saveState} />}
      <button
        onClick={onFocus}
        disabled={!card}
        title={`Focus mode (${MOD_KEY}⇧F)`}
        className="flex h-7.5 items-center gap-1.5 rounded-md px-2 text-[12.5px] text-text-2 transition-colors hover:bg-hover hover:text-text disabled:opacity-40"
      >
        <Maximize2 size={14} aria-hidden="true" />
        Focus
      </button>
      {card && <PinButton pinned={card.pinned} onClick={props.onPin} />}
      {card && <MoreMenu onDelete={props.onDelete} />}
      <IconButton label="Close" onClick={onClose}>
        <X size={15} />
      </IconButton>
    </div>
  )
}

function FocusHeader({ onExit, ...props }: HeaderProps & { onExit: () => void }) {
  const { card, board } = props
  return (
    <div className="flex h-13 shrink-0 flex-wrap items-center gap-1.5 px-4">
      <button
        onClick={onExit}
        className="flex h-7.5 items-center gap-1.5 rounded-md px-2 text-[13px] text-text-2 transition-colors hover:bg-hover hover:text-text"
      >
        <ChevronLeft size={15} aria-hidden="true" />
        {board?.title ?? "Back"}
      </button>
      {card && (
        <>
          <span aria-hidden="true" className="text-text-4">/</span>
          <StatusMenu {...props} />
        </>
      )}
      <div className="flex-1" />
      {card && <SaveIndicator state={props.saveState} />}
      {card && <PinButton pinned={card.pinned} onClick={props.onPin} />}
      {card && <MoreMenu onDelete={props.onDelete} />}
      <button
        onClick={onExit}
        className="ml-1 flex h-7.5 items-center gap-2 rounded-lg border border-border px-2.5 text-[12.5px] text-text transition-colors hover:bg-hover"
      >
        <Minimize2 size={14} aria-hidden="true" />
        Exit focus
        <Kbd>Esc</Kbd>
      </button>
    </div>
  )
}

/** The card's column, shown as a status pill. Picking another column moves the card to its end. */
function StatusMenu({ card, board, moving, onMove }: HeaderProps) {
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

function Properties({
  card,
  checklist,
  onDueDateChange,
  dueOpen,
  onDueOpenChange,
  tagPicker,
}: {
  card: CardDetail
  checklist: ChecklistStats
  onDueDateChange: (value: string | null) => void
  dueOpen: boolean
  onDueOpenChange: (open: boolean) => void
  tagPicker: React.ReactNode
}) {
  const pct = checklist.total ? Math.round((100 * checklist.done) / checklist.total) : 0
  const complete = checklist.total > 0 && checklist.done === checklist.total
  const updated = new Date(card.updated_at)
  const updatedLabel = Number.isNaN(updated.getTime())
    ? "—"
    : updated.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })

  return (
    <dl className="mt-5.5 grid grid-cols-[120px_minmax(0,1fr)] gap-y-1.5 text-[13.5px]">
      <dt className="flex h-7 items-center gap-2 text-text-3">
        <CalendarDays size={14} aria-hidden="true" />
        Due
      </dt>
      <dd className="flex h-7 items-center">
        <DueDatePicker value={card.due_date} onChange={onDueDateChange} open={dueOpen} onOpenChange={onDueOpenChange} />
      </dd>
      {checklist.total > 0 && (
        <>
          <dt className="flex h-7 items-center gap-2 text-text-3">
            <CheckSquare size={14} aria-hidden="true" />
            Checklist
          </dt>
          <dd className="flex h-7 items-center gap-2.5 text-text">
            <span aria-hidden="true" className="h-1.25 w-30 overflow-hidden rounded-full bg-border-subtle">
              <span
                className={cn("block h-full rounded-full transition-[width]", complete ? "bg-success" : "bg-brand")}
                style={{ width: `${pct}%` }}
              />
            </span>
            {checklist.done} of {checklist.total} done
          </dd>
        </>
      )}
      <dt className="flex h-7 items-center gap-2 text-text-3">
        <Clock size={14} aria-hidden="true" />
        Updated
      </dt>
      <dd className="flex h-7 items-center text-text">{updatedLabel}</dd>
      <dt className="flex h-7 items-center gap-2 text-text-3">
        <TagIcon size={14} aria-hidden="true" />
        Tags
      </dt>
      <dd className="flex min-h-7 items-center">{tagPicker}</dd>
    </dl>
  )
}

function SaveIndicator({ state }: { state: SaveState }) {
  return (
    <span role="status" className="mr-1.5 inline-flex items-center gap-1.5 text-[12.5px] text-text-3">
      {state === "saved" && <Check size={13} strokeWidth={2.2} className="text-success" aria-hidden="true" />}
      {state === "saving" ? "Saving…" : state === "error" ? <span className="text-danger">Couldn't save</span> : "Saved"}
    </span>
  )
}

function Backlinks({
  items,
  targetTitle,
  onOpen,
}: {
  items: Backlink[]
  targetTitle: string
  onOpen: (card: Backlink) => void
}) {
  return (
    <section aria-labelledby="backlinks-h" className="mt-11 flex flex-col gap-2 border-t border-border-subtle pt-4.5">
      <h2 id="backlinks-h" className="mb-1 flex items-center gap-2 text-[13px] font-semibold text-text-3">
        <Link2 size={14} aria-hidden="true" />
        Linked from {items.length} {items.length === 1 ? "note" : "notes"}
      </h2>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onOpen(item)}
          className="flex flex-col gap-0.75 rounded-[10px] border border-border px-3 py-2.5 text-left transition-colors hover:bg-hover"
        >
          <span className="text-sm font-[550] text-text">
            {item.title}{" "}
            <span className="text-[12.5px] font-normal text-text-3">
              · {item.board_title} · {item.column_title}
            </span>
          </span>
          {item.snippet && <Snippet text={item.snippet} highlight={targetTitle} />}
        </button>
      ))}
    </section>
  )
}

/** The linking sentence, with this card's title shown as a link chip. */
function Snippet({ text, highlight }: { text: string; highlight: string }) {
  const at = text.indexOf(highlight)
  if (at < 0) return <span className="text-[13px] leading-normal text-text-2">{text}</span>
  return (
    <span className="text-[13px] leading-normal text-text-2">
      {text.slice(0, at)}
      <span className="rounded-[4px] bg-brand-soft px-1 text-brand-ink">{highlight}</span>
      {text.slice(at + highlight.length)}
    </span>
  )
}

function PinButton({ pinned, onClick }: { pinned: boolean; onClick: () => void }) {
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

function MoreMenu({ onDelete }: { onDelete: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="More options"
        className="grid size-7.5 place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text"
      >
        <MoreHorizontal size={15} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2 /> Delete card
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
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

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-border px-1 text-[11px] text-text-3">{children}</kbd>
}
