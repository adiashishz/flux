import { useEffect, useMemo, useRef, useState } from "react"
import { useMatch, useNavigate } from "react-router-dom"
import {
  CalendarDays,
  CheckSquare,
  Tag as TagIcon,
  Link2,
  ChevronLeft,
  Clock,
  FileText,
  Maximize2,
  Minimize2,
  StickyNote,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { editorOpenCount, useUIStore } from "@/store/ui"
import {
  useBacklinks,
  useCard,
  useCardLookup,
  useCreateCard,
  useMoveCard,
  useUpdateCard,
} from "@/hooks/queries/useCards"
import { useConnectorWrites } from "@/hooks/useConnectorWrites"
import { useOpenCard } from "@/hooks/useOpenCard"
import { useCreateNote } from "@/hooks/queries/useNotes"
import { useStickies } from "@/hooks/queries/useStickies"
import { useDictationSource } from "@/hooks/queries/useVoice"
import * as desktopApi from "@/services/desktopApi"
import { cardPlace } from "@/utils/cardPlace"
import * as cardsApi from "@/services/cardsApi"
import { NoteLinkContext } from "./extensions/noteLinkContext"
import type { LinkProvider } from "./extensions/LinkSuggestion"
import { useBoard } from "@/hooks/queries/useBoards"
import { useCurrentBoardId } from "@/hooks/useCurrentBoardId"
import { useDebounce } from "@/hooks/useDebounce"
import formatDate from "@/utils/formatDate"
import { MOD_KEY } from "@/utils/platform"
import { DICTATION_SCOPE, TipTapEditor } from "./components/TipTapEditor"
import { IconButton, Kbd, PinButton, SaveIndicator, StatusMenu, type SaveState } from "./components/CardHeaderParts"
import { DueDatePicker } from "./components/DueDatePicker"
import { TagPicker } from "@/features/tags/TagPicker"
import { CardActions } from "@/features/card/components/CardActions"
import { useCreateTag, useTags, useUpdateTag } from "@/hooks/queries/useTags"
import { checklistStats, linkedCardIds, parseNoteJSON, readingMinutes, wordCount, type ChecklistStats } from "./noteStats"
import type { Backlink, BoardDetail, CardDetail } from "@/types"

const SAVE_DELAY_MS = 800
/** Portalled things a click outside the panel can land in without closing it: menus, dialogs, toasts, the [[ and / menus. */
const OUTSIDE_CLICK_IGNORED =
  '[role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"], [aria-live], [data-note-popup]'

/**
 * The card's note. Always mounted in AppLayout (hard rule 4); it floats over the board in
 * "peek" mode and fills the window in "focus" mode. There is no scrim, so the board stays usable.
 * On /notes/:cardId it is the standalone note's page instead: it fills the main column beside the
 * sidebar, and the URL (not the store) picks the card. Esc and clicks outside don't close it there.
 */
export function EditorPanel() {
  const noteRoute = useMatch("/notes/:cardId")
  const pageCardId = noteRoute?.params.cardId ?? null
  const page = pageCardId !== null
  const panelOpen = useUIStore((s) => s.editorPanelOpen)
  const open = page || panelOpen
  const mode = useUIStore((s) => s.editorMode)
  const setMode = useUIStore((s) => s.setEditorMode)
  const closeEditor = useUIStore((s) => s.closeEditor)
  const storeCardId = useUIStore((s) => s.selectedCardId)
  const selectedCardId = pageCardId ?? storeCardId
  const boardId = useCurrentBoardId() ?? ""
  const focus = !page && mode === "focus"
  const navigate = useNavigate()

  // Leaving a note's page hides the panel at once; without this it would slide out like a closing peek.
  const [wasPage, setWasPage] = useState(page)
  const [instant, setInstant] = useState(false)
  if (wasPage !== page) {
    setWasPage(page)
    setInstant(wasPage)
  }
  useEffect(() => {
    if (!instant) return
    const frame = requestAnimationFrame(() => setInstant(false))
    return () => cancelAnimationFrame(frame)
  }, [instant])
  const [linkedIds, setLinkedIds] = useState<string[]>([])
  const [dueOpen, setDueOpen] = useState(false)

  const { data: card, isError: cardMissing, refetch: refetchCard } = useCard(selectedCardId)
  // Desktop app: a note stuck to the screen is edited in its sticky; here it's read only.
  const { canStick, isStuck } = useStickies()
  const stuck = isStuck(card?.id)
  const { data: board } = useBoard(boardId)
  const update = useUpdateCard(boardId, { autosave: true })
  const { mutate: updateCard } = update
  const { mutate: moveCard, isPending: moving } = useMoveCard(boardId)
  const { mutateAsync: createCardAsync } = useCreateCard(boardId)
  const { mutateAsync: createNoteAsync } = useCreateNote()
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
        // From a standalone note, [[New…]] makes another standalone note; from a card, a card in its column.
        createCard: (title) =>
          card.column_id ? createCardAsync({ columnId: card.column_id, title }) : createNoteAsync(title),
        openDueDate: () => setDueOpen(true),
      }
    : null

  // Dictation (desktop app): Whisper on this computer. A missing model's toast opens Settings → Voice.
  const voice = useDictationSource(desktopApi.isDesktop())
  const dictation = voice && { ...voice, openSettings: () => navigate("/settings?tab=voice") }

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
  // Bumped when someone else's text replaces the note on screen, to redraw the editor with it.
  const [revision, setRevision] = useState(0)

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

  // Also when the note is stuck or unstuck: start again from the server's copy (fetched before the
  // stuck set changes, see useDesktopSync).
  useEffect(() => {
    if (!card) return
    if (stuck) flushPendingContent()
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
  }, [card?.id, stuck])

  const debouncedContent = useDebounce(content, SAVE_DELAY_MS)

  useEffect(() => {
    if (!initialized.current || !card || stuck) return
    if (debouncedContent === savedContent.current) return
    savedContent.current = debouncedContent
    // The server derives the preview and checklist counts from the note.
    updateCard({ id: card.id, data: { content_markdown: debouncedContent } })
  }, [debouncedContent])

  // Claude wrote to this card through the connector (desktop app): show its version, unless something typed
  // here isn't saved yet (that would be saved over it, as between any two editors).
  useConnectorWrites(desktopApi.isDesktop(), (cardIds) => {
    if (!card || stuck || !cardIds.includes(card.id)) return
    void refetchCard().then(({ data: fresh }) => {
      if (!fresh || fresh.id !== liveCardId.current || update.isPending) return
      if (liveContent.current === savedContent.current && fresh.content_markdown !== savedContent.current) {
        setContent(fresh.content_markdown)
        liveContent.current = fresh.content_markdown
        savedContent.current = fresh.content_markdown
        noteChanged(fresh.content_markdown)
        setRevision((n) => n + 1)
      }
      if (title === savedTitle.current && fresh.title !== savedTitle.current) {
        setTitle(fresh.title)
        savedTitle.current = fresh.title
      }
      const freshDescription = fresh.description ?? ""
      if (description === savedDescription.current && freshDescription !== savedDescription.current) {
        setDescription(freshDescription)
        savedDescription.current = freshDescription
      }
    })
  })

  /**
   * The editor for `cardId` changed. Only the live card's editor counts: when a note that's already loaded
   * opens, its editor mounts and reports its text before this panel's effects have switched cards (a
   * child's effects run first), and that text must not become the previous note's pending save.
   */
  function handleContentChange(cardId: string, json: string, text: string) {
    if (cardId !== liveCardId.current) return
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

  /** Stick the note to the screen (or bring its sticky forward); what was just typed is saved first. */
  function handleStick() {
    if (!card) return
    flushPendingContent()
    void desktopApi.stickNote(card.id)
  }

  function stopAutosave() {
    initialized.current = false // nothing left to save
  }

  function handleMove(columnId: string) {
    if (!card || !board || !card.column_id || columnId === card.column_id) return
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

  // Peek: a click outside the panel closes it, as Esc does. Not when the click opened a card (that card
  // shows instead), landed in a menu or dialog (portalled outside the panel), or ended a drag.
  const panelRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!open || focus || page) return
    let press: { x: number; y: number; opens: number } | null = null
    function onPointerDown(e: PointerEvent) {
      press = { x: e.clientX, y: e.clientY, opens: editorOpenCount() }
    }
    function onClick(e: MouseEvent) {
      const start = press
      press = null
      if (!start || e.button !== 0) return
      const target = e.target
      // A menu item that closed its menu is gone from the page by now.
      if (!(target instanceof Element) || !target.isConnected) return
      if (panelRef.current?.contains(target) || target.closest(OUTSIDE_CLICK_IGNORED)) return
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5 || editorOpenCount() !== start.opens) return
      const state = useUIStore.getState()
      if (state.editorPanelOpen && state.editorMode === "peek" && !state.isDragging) state.closeEditor()
    }
    // Capture: the press is seen before anything handles it. Bubble on document: the click is checked
    // after React (which listens on the root) has run the handlers that might open a card.
    document.addEventListener("pointerdown", onPointerDown, true)
    document.addEventListener("click", onClick)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true)
      document.removeEventListener("click", onClick)
    }
  }, [open, focus, page])

  // Esc: focus → peek → closed. Cmd/Ctrl+Shift+F toggles focus mode. (Listed in features/settings/shortcuts.ts.)
  useEffect(() => {
    if (!open || page) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || useUIStore.getState().searchOpen) return
      const target = e.target as HTMLElement | null
      if (target?.closest('[role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"]')) return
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
  }, [open, page])

  // A note's page is a page: its title goes in the window title.
  useEffect(() => {
    if (page && card) document.title = card.title || "Untitled"
  }, [page, card?.title])

  const words = useMemo(() => wordCount(plainText), [plainText])
  const saveState: SaveState = update.isError
    ? "error"
    : update.isPending || content !== savedContent.current
      ? "saving"
      : "saved"

  const headerProps = {
    card,
    board,
    boardId,
    saveState,
    moving,
    onMove: handleMove,
    beforeDelete: stopAutosave,
    onPin: handlePin,
    // A deleted note's page has nothing left to show.
    onDeleted: page ? () => navigate("/") : undefined,
    onStick: canStick && card?.kind === "note" ? handleStick : undefined,
    stuck,
  }
  const wide = focus || page

  return (
    <aside
      ref={panelRef}
      {...{ [DICTATION_SCOPE]: "" }}
      aria-label={page ? "Note" : "Card note"}
      aria-hidden={!open}
      inert={!open}
      className={cn(
        "flex flex-col overflow-hidden bg-surface text-text",
        !page && !instant && "transition-transform duration-200 ease-out",
        page
          ? "absolute inset-0 z-20 bg-bg"
          : focus
            ? "fixed inset-0 z-40 bg-bg"
            : "fixed top-2.5 right-2.5 bottom-2.5 z-30 w-[min(760px,calc(100%-20px))] rounded-[14px] border border-border shadow-[0_24px_60px_rgba(28,28,26,0.18),0_4px_12px_rgba(28,28,26,0.06)]",
        !open && "pointer-events-none translate-x-[calc(100%+24px)] shadow-none"
      )}
    >
      {page ? (
        <PageHeader {...headerProps} />
      ) : focus ? (
        <FocusHeader {...headerProps} onExit={() => setMode("peek")} />
      ) : (
        <PeekHeader {...headerProps} onFocus={() => setMode("focus")} onClose={closeEditor} />
      )}

      <div className="flex-1 overflow-y-auto">
        {card ? (
          <article
            className={cn(
              "mx-auto w-full px-8",
              wide ? "max-w-[720px] pt-14 pb-28" : "max-w-[600px] pt-11 pb-20"
            )}
          >
            {stuck && (
              <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-border bg-sidebar px-3.5 py-2.5 text-[13px] text-text-2">
                <StickyNote size={15} aria-hidden="true" className="shrink-0 text-text-3" />
                <span className="min-w-0 flex-1">Stuck to your screen. Edit it there; it's read only here.</span>
                <button
                  type="button"
                  onClick={() => void desktopApi.stickNote(card.id)}
                  className="rounded-md border border-border bg-surface px-2 py-1 text-[12.5px] font-medium text-text transition-colors hover:bg-hover"
                >
                  Bring to front
                </button>
                <button
                  type="button"
                  onClick={() => void desktopApi.unstickNote(card.id)}
                  className="rounded-md px-2 py-1 text-[12.5px] font-medium text-text-2 transition-colors hover:bg-hover hover:text-text"
                >
                  Unstick
                </button>
              </div>
            )}
            <input
              value={stuck ? card.title : title}
              readOnly={stuck}
              aria-label="Card title"
              onChange={(e) => setTitle(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={fieldKeyDown(commitTitle, () => setTitle(savedTitle.current))}
              // A new note starts as "Untitled": select it so typing replaces it.
              onFocus={(e) => title === "Untitled" && e.currentTarget.select()}
              placeholder="Untitled"
              className={cn(
                "w-full bg-transparent leading-[1.15] font-[650] text-text outline-none placeholder:text-text-4",
                wide ? "text-[42px] tracking-[-0.032em]" : "text-[34px] tracking-[-0.028em]"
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

            <div className={wide ? "text-[17px] leading-[1.75]" : "text-base leading-[1.7]"}>
<NoteLinkContext.Provider value={{ cards: linkCards, onOpen: openCard }}>
                <TipTapEditor
                  // Stuck: read only, and redrawn whenever the sticky's saves arrive.
                  key={stuck ? `${card.id}:${card.updated_at}:stuck` : `${card.id}:${revision}`}
                  editable={!stuck}
                  value={card.content_markdown}
                  onChange={(json, text) => handleContentChange(card.id, json, text)}
                  onLoad={handleContentLoad}
                  linkProvider={linkProvider}
                  dictation={dictation}
                />
              </NoteLinkContext.Provider>
            </div>

            {backlinks.length > 0 && <Backlinks items={backlinks} targetTitle={card.title} onOpen={openCard} />}
          </article>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-text-3">
            {cardMissing ? "This note doesn't exist. It may have been deleted." : selectedCardId ? "Loading…" : "Select a card to view"}
          </div>
        )}
      </div>

      {card && !focus && (
        <div className="flex h-9 shrink-0 items-center gap-3.5 border-t border-border-subtle px-5 text-xs text-text-3">
          <span>{words} {words === 1 ? "word" : "words"}</span>
          <span>Created {formatDate(card.created_at)}</span>
          <div className="flex-1" />
          {page ? (
            <span>
              <Kbd>[[</Kbd> link a note
            </span>
          ) : (
            <span>
              <Kbd>Esc</Kbd> to close
            </span>
          )}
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

interface HeaderProps {
  card: CardDetail | undefined
  board: BoardDetail | undefined
  saveState: SaveState
  moving: boolean
  onMove: (columnId: string) => void
  boardId: string
  beforeDelete: () => void
  onPin: () => void
  onDeleted?: () => void
  /** Desktop app, notes only: stick to the screen. */
  onStick?: () => void
  stuck: boolean
}

/** "Stick to screen", or "Bring to front" when the note already is. */
function StickButton({ onStick, stuck }: Pick<HeaderProps, "onStick" | "stuck">) {
  if (!onStick) return null
  const label = stuck ? "Stuck to screen: bring to front" : "Stick to screen"
  return (
    <IconButton label={label} onClick={onStick}>
      <StickyNote size={15} className={stuck ? "text-brand" : undefined} />
    </IconButton>
  )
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
      <StickButton onStick={props.onStick} stuck={props.stuck} />
      {card && <PinButton pinned={card.pinned} onClick={props.onPin} />}
      {card && <MoreMenu card={card} boardId={props.boardId} beforeDelete={props.beforeDelete} />}
      <IconButton label="Close" onClick={onClose}>
        <X size={15} />
      </IconButton>
    </div>
  )
}

/** A standalone note's page: no board, no column, nothing to close. */
function PageHeader(props: HeaderProps) {
  const { card } = props
  return (
    <div className="flex h-12 shrink-0 items-center gap-1 border-b border-border-subtle pr-3 pl-5">
      <span className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-text-3">
        <FileText size={14} aria-hidden="true" className="shrink-0" />
        Notes
      </span>
      {card && <SaveIndicator state={props.saveState} />}
      <StickButton onStick={props.onStick} stuck={props.stuck} />
      {card && <PinButton pinned={card.pinned} onClick={props.onPin} />}
      {card && (
        <MoreMenu card={card} boardId={props.boardId} beforeDelete={props.beforeDelete} onDeleted={props.onDeleted} />
      )}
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
      <StickButton onStick={props.onStick} stuck={props.stuck} />
      {card && <PinButton pinned={card.pinned} onClick={props.onPin} />}
      {card && <MoreMenu card={card} boardId={props.boardId} beforeDelete={props.beforeDelete} />}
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
              · {cardPlace(item)}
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

function MoreMenu({
  card,
  boardId,
  beforeDelete,
  onDeleted,
}: {
  card: CardDetail
  boardId: string
  beforeDelete: () => void
  onDeleted?: () => void
}) {
  return (
    <CardActions
      card={card}
      boardId={boardId}
      showPin={false}
      beforeDelete={beforeDelete}
      onDeleted={onDeleted}
      triggerClassName="size-7.5 rounded-md"
    />
  )
}

