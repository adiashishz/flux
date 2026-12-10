import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ReactFlowProvider } from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import axios from "axios"
import { useBoard } from "@/hooks/queries/useBoards"
import { useCard, useCardLookup, useMoveCard, useUpdateCard } from "@/hooks/queries/useCards"
import { useAiStatus } from "@/hooks/queries/useAiStatus"
import { useCreateDiagram } from "@/hooks/queries/useDiagram"
import { boardPath, useOpenCard } from "@/hooks/useOpenCard"
import * as cardsApi from "@/services/cardsApi"
import { useUIStore } from "@/store/ui"
import { toast } from "@/store/toast"
import { parseNoteJSON, type JSONNode } from "@/features/editor/noteStats"
import type { SaveState } from "@/features/editor/components/CardHeaderParts"
import type { CanvasDoc, CardRef, SearchResult } from "@/types"
import { CanvasTopBar } from "./components/CanvasTopBar"
import { CardPicker } from "./components/CardPicker"
import { DiagramDialog } from "./components/DiagramDialog"
import { Whiteboard, type WhiteboardHandle } from "./components/Whiteboard"
import type { ExportFormat } from "./export"

const SAVE_DELAY_MS = 800

/**
 * A canvas card's whiteboard, at /boards/:id/canvas/:cardId. Data owner (hard rule 8): it loads the
 * card, its board and the linked cards, and saves the drawing the whiteboard reports, 800ms after the
 * last finished edit. "Notes" opens the usual note panel over the canvas.
 */
export function CanvasPage() {
  const { id: boardId = "", cardId = "" } = useParams()
  const navigate = useNavigate()
  const { data: card, isError, error } = useCard(cardId)
  const { data: board } = useBoard(boardId)
  const update = useUpdateCard(boardId, { autosave: true })
  const { mutate: updateCard } = update
  const { mutate: moveCard, isPending: moving } = useMoveCard(boardId)
  const { data: aiStatus } = useAiStatus(true)
  const diagram = useCreateDiagram()
  const openCard = useOpenCard()
  const notesOpen = useUIStore((s) => s.editorPanelOpen && s.selectedCardId === cardId)
  const setSelectedCard = useUIStore((s) => s.setSelectedCard)
  const openEditor = useUIStore((s) => s.openEditor)
  const closeEditor = useUIStore((s) => s.closeEditor)

  const [linkedIds, setLinkedIds] = useState<string[]>([])
  const { data: linked, isLoading: linksLoading } = useCardLookup(linkedIds)
  const linkedCards = useMemo(
    () => (linksLoading ? undefined : new Map((linked ?? []).map((c) => [c.id, c]))),
    [linked, linksLoading]
  )

  const whiteboard = useRef<WhiteboardHandle>(null)
  const [diagramOpen, setDiagramOpen] = useState(false)
  const [diagramError, setDiagramError] = useState<string | null>(null)
  const [picking, setPicking] = useState<"place" | "link" | null>(null)

  // ── Autosave ──────────────────────────────────────────────────────────────
  // The canvas waiting to be saved, with its card: leaving for another canvas saves it after this page has
  // already re-rendered for the next card, so the id can't come from the current props.
  const pending = useRef<{ cardId: string; doc: CanvasDoc } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const stopped = useRef(false)
  const [unsaved, setUnsaved] = useState(false)

  const save = useCallback(() => {
    clearTimeout(timer.current)
    const next = pending.current
    pending.current = null
    setUnsaved(false)
    if (!next || stopped.current) return
    updateCard({ id: next.cardId, data: { canvas: next.doc } })
  }, [updateCard])

  const saveRef = useRef(save)
  saveRef.current = save

  const handleChange = useCallback((changedCardId: string, doc: CanvasDoc) => {
    pending.current = { cardId: changedCardId, doc }
    setUnsaved(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => saveRef.current(), SAVE_DELAY_MS)
  }, [])

  // Leaving the page (or switching canvas) saves what is waiting instead of dropping it.
  useEffect(() => {
    stopped.current = false
    return () => saveRef.current()
  }, [cardId])

  // Closing the tab inside the 800ms window asks first.
  useEffect(() => {
    if (!unsaved) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [unsaved])

  // A note opened through this URL belongs in the note panel on its board.
  useEffect(() => {
    if (card && card.id === cardId && card.kind !== "canvas") {
      navigate(boardPath(boardId, board?.workspace_id ?? null), { replace: true })
      setSelectedCard(card.id)
      openEditor()
    }
  }, [card, cardId, boardId, board?.workspace_id, navigate, setSelectedCard, openEditor])

  const backToBoard = useCallback(
    () => navigate(boardPath(boardId, board?.workspace_id ?? null)),
    [navigate, boardId, board?.workspace_id]
  )

  const handleOpenCard = useCallback(
    (target: CardRef) => {
      if (target.kind === "canvas") {
        openCard(target)
        return
      }
      // A linked note opens over the canvas when it's on this board; otherwise go to its board.
      if (target.board_id === boardId) {
        setSelectedCard(target.id)
        openEditor()
      } else {
        openCard(target)
      }
    },
    [openCard, boardId, setSelectedCard, openEditor]
  )

  const searchCards = useCallback((q: string) => cardsApi.searchTitles(q), [])

  if (isError) {
    const gone = axios.isAxiosError(error) && error.response?.status === 404
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-text-2">
        <p>{gone ? "This canvas doesn't exist anymore." : "Couldn't load this canvas."}</p>
        <Link to={boardPath(boardId, board?.workspace_id ?? null)} className="font-medium text-brand-ink hover:underline">
          Back to the board
        </Link>
      </div>
    )
  }

  if (!card || card.id !== cardId || card.kind !== "canvas") {
    return <div className="flex h-full items-center justify-center text-sm text-text-3">Loading…</div>
  }

  const saveState: SaveState = update.isError ? "error" : update.isPending || unsaved ? "saving" : "saved"
  const aiReady = !!aiStatus?.enabled && !!aiStatus?.configured

  function handleExport(format: ExportFormat) {
    whiteboard.current
      ?.exportImage(format, card!.title)
      .then((done) => {
        if (!done) toast.error("Nothing to export yet. Add something to the canvas first.")
      })
      .catch(() => toast.error("Couldn't export the canvas."))
  }

  function handleGenerate(prompt: string, useNotes: boolean) {
    setDiagramError(null)
    diagram.mutate(
      { prompt, ...(useNotes ? { card_id: cardId } : {}) },
      {
        onSuccess: (result) => {
          whiteboard.current?.insertDiagram(result)
          setDiagramOpen(false)
          toast.success(`Added “${result.title}”`)
        },
        onError: (err) => setDiagramError(diagramErrorMessage(err)),
      }
    )
  }

  function handlePick(picked: Omit<SearchResult, "score">) {
    const ref: CardRef = {
      id: picked.id,
      kind: picked.kind,
      title: picked.title,
      column_title: picked.column_title,
      board_id: picked.board_id,
      board_title: picked.board_title,
      workspace_id: null,
    }
    if (picking === "link") whiteboard.current?.linkSelection(ref)
    else whiteboard.current?.insertCard(ref)
    setPicking(null)
  }

  return (
    <div className="flex h-full flex-col">
      <ReactFlowProvider>
        <CanvasTopBar
          card={card}
          board={board}
          boardId={boardId}
          saveState={saveState}
          moving={moving}
          aiReady={aiReady}
          aiProblem={aiStatus?.problem ?? null}
          notesOpen={notesOpen}
          onBack={backToBoard}
          onRename={(title) => updateCard({ id: card.id, data: { title } })}
          onMove={(columnId) => {
            const destination = board?.columns.find((c) => c.id === columnId)
            if (!destination || !card.column_id || columnId === card.column_id) return
            moveCard({
              id: card.id,
              payload: { source_column_id: card.column_id, destination_column_id: columnId, destination_index: destination.cards.length },
            })
          }}
          onDiagram={() => {
            setDiagramError(null)
            setDiagramOpen(true)
          }}
          onExport={handleExport}
          onNotes={() => {
            if (notesOpen) closeEditor()
            else {
              setSelectedCard(card.id)
              openEditor()
            }
          }}
          beforeDelete={() => {
            stopped.current = true
            clearTimeout(timer.current)
          }}
          onDeleted={backToBoard}
        />
        <div className="relative min-h-0 flex-1">
          <Whiteboard
            key={card.id}
            ref={whiteboard}
            initial={card.canvas}
            onChange={(doc) => handleChange(card.id, doc)}
            linkedCards={linkedCards}
            onLinkedIdsChange={setLinkedIds}
            onOpenCard={handleOpenCard}
            onPickCard={setPicking}
            shortcutsEnabled={!diagramOpen && picking === null}
          />
        </div>
      </ReactFlowProvider>

      <DiagramDialog
        open={diagramOpen}
        onOpenChange={setDiagramOpen}
        hasNotes={hasNoteText(parseNoteJSON(card.content_markdown))}
        pending={diagram.isPending}
        error={diagramError}
        onGenerate={handleGenerate}
      />
      <CardPicker
        open={picking !== null}
        onOpenChange={(open) => !open && setPicking(null)}
        title={picking === "link" ? "Link to a card" : "Add a card to the canvas"}
        search={searchCards}
        excludeId={card.id}
        onPick={handlePick}
      />
    </div>
  )
}

function hasNoteText(doc: JSONNode | null): boolean {
  if (!doc) return false
  if (doc.type === "text" && typeof doc.text === "string" && doc.text.trim()) return true
  return (doc.content ?? []).some(hasNoteText)
}

/** The server's reason (provider errors come back as 502 with a safe message), else a plain fallback. */
function diagramErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const detail = (error.response?.data as { detail?: unknown } | undefined)?.detail
    if (typeof detail === "string") return detail
    if (error.response?.status === 429) return "Too many AI requests. Try again in a minute."
    if (!error.response) return "Couldn't reach the server. Check your connection."
  }
  return "Couldn't draw that diagram. Try again."
}
