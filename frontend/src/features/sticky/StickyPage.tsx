import { useEffect, useMemo, useRef, useState } from "react"
import { useParams } from "react-router-dom"
import { FileText, Layers, SquareArrowOutUpRight, X } from "lucide-react"
import { useCard, useCardLookup, useCreateCard, useUpdateCard } from "@/hooks/queries/useCards"
import { useCreateNote } from "@/hooks/queries/useNotes"
import { useDictationSource } from "@/hooks/queries/useVoice"
import { useApplyTheme } from "@/hooks/useApplyTheme"
import { useDebounce } from "@/hooks/useDebounce"
import { usePageTitle } from "@/hooks/usePageTitle"
import * as cardsApi from "@/services/cardsApi"
import { useConnectorWrites } from "@/hooks/useConnectorWrites"
import * as desktopApi from "@/services/desktopApi"
import { cn } from "@/lib/utils"
import { cardPlace } from "@/utils/cardPlace"
import { Toaster } from "@/components/common/Toaster"
import { TipTapEditor } from "@/features/editor/components/TipTapEditor"
import { NoteLinkContext } from "@/features/editor/extensions/noteLinkContext"
import type { LinkProvider } from "@/features/editor/extensions/LinkSuggestion"
import { checklistStats, linkedCardIds, parseNoteJSON, type ChecklistStats } from "@/features/editor/noteStats"

const SAVE_DELAY_MS = 800
/** The window's title bar drags it; buttons and fields inside it don't. */
const DRAG = "[-webkit-app-region:drag]"
const NO_DRAG = "[-webkit-app-region:no-drag]"

/**
 * A note stuck to the screen (desktop app): the page inside a small always-on-top window that
 * desktop/src/stickies.ts opens at /sticky/:cardId, outside AppLayout. DATA OWNER.
 * While a note is stuck, this is the only place it's edited: the main window shows it read only.
 */
export function StickyPage() {
  useApplyTheme()
  const { cardId = "" } = useParams()
  const { data: card, isError, refetch: refetchCard } = useCard(cardId)
  // Board and column names for the title bar (the card detail has the column only).
  const { data: place } = useCardLookup(cardId ? [cardId] : [])
  usePageTitle(card ? `${card.title || "Untitled"} · Flux` : "Flux")

  const { mutate: updateCard, mutateAsync: updateCardAsync, isPending, isError: saveFailed } = useUpdateCard(undefined, {
    autosave: true,
  })
  const { mutateAsync: createCardAsync } = useCreateCard("")
  const { mutateAsync: createNoteAsync } = useCreateNote()

  const [title, setTitle] = useState("")
  const [content, setContent] = useState("")
  const [checklist, setChecklist] = useState<ChecklistStats>({ done: 0, total: 0 })
  const [linkedIds, setLinkedIds] = useState<string[]>([])
  const initialized = useRef(false)
  const savedTitle = useRef("")
  const savedContent = useRef("")
  const liveContent = useRef("")
  const [revision, setRevision] = useState(0)

  const { data: linkedCards, isLoading: linksLoading } = useCardLookup(linkedIds)
  const linkCards = useMemo(
    () => (linksLoading ? undefined : new Map((linkedCards ?? []).map((c) => [c.id, c]))),
    [linkedCards, linksLoading]
  )

  // [[ links search and create like in the note panel; there's no due date picker here.
  const linkProvider = useRef<LinkProvider | null>(null)
  linkProvider.current = card
    ? {
        currentCardId: card.id,
        columnTitle: card.column_title,
        search: cardsApi.searchTitles,
        createCard: (name) =>
          card.column_id ? createCardAsync({ columnId: card.column_id, title: name }) : createNoteAsync(name),
      }
    : null

  // "Show on every workspace": off until turned on here; the shell remembers it with the sticky's place.
  // null where the desktop can't do it (native Wayland, Windows), and the button is hidden.
  const [allWorkspaces, setAllWorkspaces] = useState<boolean | null>(null)
  useEffect(() => {
    if (!desktopApi.isDesktop()) return
    void desktopApi.getStickyWorkspaces().then((state) => setAllWorkspaces(state?.supported ? state.allWorkspaces : null))
  }, [])
  async function toggleAllWorkspaces() {
    setAllWorkspaces(await desktopApi.setStickyWorkspaces(!allWorkspaces))
  }

  // Dictation like in the note panel (there's no Settings in this window: a missing model's toast says where).
  const dictation = useDictationSource(desktopApi.isDesktop())

  function noteChanged(raw: string) {
    const doc = parseNoteJSON(raw)
    setChecklist(checklistStats(doc))
    setLinkedIds(linkedCardIds(doc))
  }

  useEffect(() => {
    if (!card) return
    initialized.current = false
    setTitle(card.title)
    setContent(card.content_markdown)
    savedTitle.current = card.title
    savedContent.current = card.content_markdown
    liveContent.current = card.content_markdown
    noteChanged(card.content_markdown)
    const t = setTimeout(() => { initialized.current = true }, 0)
    return () => clearTimeout(t)
  }, [card?.id])

  // Claude wrote to this note through the connector: show its version, unless there's unsaved typing here.
  useConnectorWrites(true, (cardIds) => {
    if (!card || !cardIds.includes(card.id)) return
    void refetchCard().then(({ data: fresh }) => {
      if (!fresh || isPending) return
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
    })
  })

  /** Save, then tell the main window so it shows the new text. */
  function save(data: { title?: string; content_markdown?: string }) {
    if (!card) return
    updateCard({ id: card.id, data }, { onSuccess: () => desktopApi.cardSaved(card.id) })
  }

  const debouncedContent = useDebounce(content, SAVE_DELAY_MS)
  useEffect(() => {
    if (!initialized.current || !card || debouncedContent === savedContent.current) return
    savedContent.current = debouncedContent
    save({ content_markdown: debouncedContent })
  }, [debouncedContent])

  // Closing the window (or quitting Flux) within 800ms of typing: send the last words anyway.
  useEffect(() => {
    function flushOnUnload() {
      if (!card || !initialized.current || liveContent.current === savedContent.current) return
      void fetch(`/api/v1/cards/${card.id}/`, {
        method: "PATCH",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content_markdown: liveContent.current }),
      })
    }
    window.addEventListener("beforeunload", flushOnUnload)
    return () => window.removeEventListener("beforeunload", flushOnUnload)
  }, [card?.id])

  function commitTitle() {
    const trimmed = title.trim()
    if (!trimmed || trimmed === savedTitle.current) {
      setTitle(savedTitle.current)
      return
    }
    savedTitle.current = trimmed
    save({ title: trimmed })
  }

  /** × : save what's pending, then close (which unsticks the note). */
  async function close() {
    if (card && initialized.current && liveContent.current !== savedContent.current) {
      savedContent.current = liveContent.current
      try {
        await updateCardAsync({ id: card.id, data: { content_markdown: liveContent.current } })
        desktopApi.cardSaved(card.id)
      } catch {
        return // the toast says it failed; stay open so nothing is lost
      }
    }
    window.close()
  }

  const saving = isPending || content !== savedContent.current
  const pct = checklist.total ? Math.round((100 * checklist.done) / checklist.total) : 0

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-surface text-text">
      <header className={cn("flex h-9 shrink-0 items-center gap-1.5 border-b border-border-subtle pr-1.5 pl-3", DRAG)}>
        <FileText size={13} aria-hidden="true" className="shrink-0 text-text-3" />
        <span className="min-w-0 flex-1 truncate text-xs text-text-3">{place?.[0] ? cardPlace(place[0]) : "Flux"}</span>
        <span
          role="status"
          title={saveFailed ? "Not saved" : saving ? "Saving…" : "Saved"}
          className={cn("size-1.5 shrink-0 rounded-full", saveFailed ? "bg-danger" : saving ? "bg-warning" : "bg-success")}
        >
          <span className="sr-only">{saveFailed ? "Not saved" : saving ? "Saving" : "Saved"}</span>
        </span>
        {allWorkspaces !== null && (
          <HeaderButton
            label={allWorkspaces ? "On every workspace (click to keep it on this one)" : "Show on every workspace"}
            pressed={allWorkspaces}
            onClick={toggleAllWorkspaces}
          >
            <Layers size={13} />
          </HeaderButton>
        )}
        {card && (
          <HeaderButton label="Open in Flux" onClick={() => desktopApi.openInMain(card.id)}>
            <SquareArrowOutUpRight size={13} />
          </HeaderButton>
        )}
        <HeaderButton label="Close (unstick)" onClick={close}>
          <X size={14} />
        </HeaderButton>
      </header>

      {checklist.total > 0 && (
        <div
          role="progressbar"
          aria-label="Checklist"
          aria-valuenow={checklist.done}
          aria-valuemax={checklist.total}
          className="h-0.75 shrink-0 bg-border-subtle"
        >
          <div
            className={cn("h-full transition-[width]", checklist.done === checklist.total ? "bg-success" : "bg-brand")}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-6">
        {card && card.kind === "note" ? (
          <>
            <input
              value={title}
              aria-label="Title"
              onChange={(e) => setTitle(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === "Enter") e.currentTarget.blur()
                if (e.key === "Escape") {
                  setTitle(savedTitle.current)
                  e.currentTarget.blur()
                }
              }}
              placeholder="Untitled"
              className="mb-2 w-full bg-transparent text-[17px] leading-snug font-semibold text-text outline-none placeholder:text-text-4"
            />
            <div className="text-[14px] leading-[1.6]">
              <NoteLinkContext.Provider value={{ cards: linkCards, onOpen: (c) => desktopApi.openInMain(c.id) }}>
                <TipTapEditor
                  key={`${card.id}:${revision}`}
                  compact
                  value={card.content_markdown}
                  linkProvider={linkProvider}
                  dictation={dictation}
                  onChange={(json) => {
                    liveContent.current = json
                    setContent(json)
                    noteChanged(json)
                  }}
                  onLoad={(json) => noteChanged(json)}
                />
              </NoteLinkContext.Provider>
            </div>
          </>
        ) : (
          <p className="pt-6 text-center text-sm text-text-3">
            {isError
              ? "This note doesn't exist any more."
              : card
                ? "Only notes can be stuck to the screen."
                : "Loading…"}
          </p>
        )}
      </div>
      <Toaster />
    </div>
  )
}

function HeaderButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string
  /** A switch: shown highlighted while on */
  pressed?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={cn(
        "grid size-6.5 shrink-0 place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text",
        pressed && "bg-brand-soft text-brand-ink hover:bg-brand-soft hover:text-brand-ink",
        NO_DRAG
      )}
    >
      {children}
    </button>
  )
}
