import { useState } from "react"
import { Link, useParams } from "react-router-dom"
import { usePageTitle } from "@/hooks/usePageTitle"
import { Kanban, List, Calendar, ChevronDown, FileText, Plus, Sparkles, Workflow } from "lucide-react"
import {
  DndContext,
  DragOverlay,
  closestCorners,
  useSensor,
  useSensors,
  PointerSensor,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
} from "@dnd-kit/core"
import { SortableContext, arrayMove, horizontalListSortingStrategy } from "@dnd-kit/sortable"
import { useQueryClient } from "@tanstack/react-query"
import { Column } from "@/features/column/Column"
import { AddColumnButton } from "@/features/column/components/AddColumnButton"
import { useUIStore } from "@/store/ui"
import { DragOverlayCard } from "@/features/card/components/DragOverlayCard"
import { useBoard, boardKeys, useMoveColumn, useUpdateBoard } from "@/hooks/queries/useBoards"
import { useCreateCard, useMoveCard } from "@/hooks/queries/useCards"
import { useWorkspaces } from "@/hooks/queries/useWorkspaces"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useNewCanvas } from "@/features/canvas/useNewCanvas"
import { cn } from "@/utils/cn"
import { filterCardsByTags } from "@/features/tags/tagLogic"
import { TagFilterMenu } from "./components/TagFilterMenu"
import { BoardActions } from "./components/BoardActions"
import { InlineRenameInput } from "@/components/common/InlineRenameInput"
import { DragDisabledContext } from "./dragContext"
import type { Tag } from "@/types"
import type { BoardDetail, Card as CardType, Column as ColumnType } from "@/types"

// Only the board view exists today; the others are shown as coming soon.
const VIEWS = [
  { label: "Board", icon: Kanban, ready: true },
  { label: "List", icon: List, ready: false },
  { label: "Calendar", icon: Calendar, ready: false },
] as const

type ActiveItem =
  | { type: "card"; data: CardType; sourceColumnId: string }
  | { type: "column"; data: ColumnType & { cards: CardType[] } }

function ColumnDragOverlay({ column }: { column: ColumnType & { cards: CardType[] } }) {
  return (
    <div className="flex w-72 shrink-0 rotate-1 cursor-grabbing flex-col gap-2 opacity-95">
      <div className="flex h-8 items-center gap-2 px-1.5">
        <span aria-hidden="true" className="size-2 rounded-full bg-text-4" />
        <h3 className="truncate text-[13.5px] font-semibold text-text">{column.title}</h3>
        <span className="text-[12.5px] text-text-3">{column.cards.length}</span>
      </div>
      <div className="flex flex-col gap-2">
        {column.cards.map(card => (
          <DragOverlayCard key={card.id} card={card} />
        ))}
      </div>
    </div>
  )
}

export function BoardView() {
  const { id } = useParams<{ id: string }>()
  const [activeItem, setActiveItem] = useState<ActiveItem | null>(null)

  const { data: board, isLoading, isError } = useBoard(id ?? "")
  const qc = useQueryClient()
  const { mutate: moveCard } = useMoveCard(board?.id ?? "")
  const { mutate: moveColumn } = useMoveColumn(board?.id ?? "")
  const { mutate: createCard } = useCreateCard(board?.id ?? "")
  const newCanvas = useNewCanvas(board?.id ?? "")
  const { data: workspaces } = useWorkspaces()
  const setAiPanelOpen = useUIStore((s) => s.setAiPanelOpen)
  const sidebarOpen = useUIStore((s) => s.sidebarOpen)
  // Leave room at the end of the board so the last columns can scroll out from under the floating note.
  const notePeekOpen = useUIStore((s) => s.editorPanelOpen && s.editorMode === "peek")

  const [tagFilter, setTagFilter] = useState<string[]>([])
  const [renamingTitle, setRenamingTitle] = useState(false)
  const { mutate: updateBoard } = useUpdateBoard()
  const filtering = tagFilter.length > 0
  // Dragging is off while filtered: hidden cards would make the drop index wrong.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))

  usePageTitle(board?.title ?? "")

  function handleDragStart(event: DragStartEvent) {
    useUIStore.getState().setDragging(true)
    if (!board) return
    const type = event.active.data.current?.type as "card" | "column"

    if (type === "card") {
      const sourceCol = board.columns.find(col => col.cards.some(c => c.id === event.active.id))
      const card = sourceCol?.cards.find(c => c.id === event.active.id)
      if (card && sourceCol) setActiveItem({ type: "card", data: card, sourceColumnId: sourceCol.id })
    } else if (type === "column") {
      const col = board.columns.find(c => c.id === event.active.id)
      if (col) setActiveItem({ type: "column", data: col })
    }
  }

  function handleDragOver(event: DragOverEvent) {
    if (!board) return
    const { active, over } = event
    if (!over) return

    if (active.data.current?.type !== "card") return

    const activeId = active.id as string
    const overId = over.id as string

    const sourceColumn = board.columns.find(col => col.cards.some(c => c.id === activeId))
    const destColumn =
      board.columns.find(col => col.cards.some(c => c.id === overId)) ??
      board.columns.find(col => col.id === overId)

    if (!sourceColumn || !destColumn) return
    if (sourceColumn.id === destColumn.id) return

    qc.setQueryData<BoardDetail>(boardKeys.detail(board.id), (old) => {
      if (!old) return old
      const activeCard = sourceColumn.cards.find(c => c.id === activeId)!
      const overIndex = destColumn.cards.findIndex(c => c.id === overId)
      const insertAt = overIndex === -1 ? destColumn.cards.length : overIndex

      return {
        ...old,
        columns: old.columns.map(col => {
          if (col.id === sourceColumn.id) {
            return { ...col, cards: col.cards.filter(c => c.id !== activeId) }
          }
          if (col.id === destColumn.id) {
            const newCards = [...col.cards]
            newCards.splice(insertAt, 0, { ...activeCard, column_id: destColumn.id })
            return { ...col, cards: newCards }
          }
          return col
        }),
      }
    })
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    // Save before clearing — sourceColumnId is captured at drag start, before onDragOver mutations
    const savedItem = activeItem
    setActiveItem(null)
    useUIStore.getState().setDragging(false)

    if (!over || !board) return

    const activeId = active.id as string
    const overId = over.id as string
    const type = active.data.current?.type as "card" | "column"
    const boardId = board.id

    // Always read the live cache — onDragOver may have already moved cards between columns
    const currentBoard = qc.getQueryData<BoardDetail>(boardKeys.detail(boardId))
    if (!currentBoard) return

    if (type === "card" && savedItem?.type === "card") {
      const sourceColumnId = savedItem.sourceColumnId

      const destColumn =
        currentBoard.columns.find(col => col.cards.some(c => c.id === overId)) ??
        currentBoard.columns.find(col => col.id === overId)
      if (!destColumn) return

      if (sourceColumnId === destColumn.id) {
        // Same-column reorder: onDragOver never touched the cache, so currentBoard is the original order
        const cards = destColumn.cards
        const oldIndex = cards.findIndex(c => c.id === activeId)
        const newIndex = cards.findIndex(c => c.id === overId)
        if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return

        const reordered = arrayMove(cards, oldIndex, newIndex)
        const snapshot = qc.getQueryData<BoardDetail>(boardKeys.detail(boardId))

        qc.setQueryData<BoardDetail>(boardKeys.detail(boardId), (old) => {
          if (!old) return old
          return {
            ...old,
            columns: old.columns.map(col =>
              col.id === destColumn.id ? { ...col, cards: reordered } : col
            ),
          }
        })

        moveCard(
          { id: activeId, payload: { source_column_id: sourceColumnId, destination_column_id: destColumn.id, destination_index: newIndex } },
          { onError: () => qc.setQueryData(boardKeys.detail(boardId), snapshot) }
        )
      } else {
        // Cross-column: onDragOver already placed the card in destColumn in the cache
        const cardPositionInDest = destColumn.cards.findIndex(c => c.id === activeId)
        const destination_index = cardPositionInDest === -1 ? destColumn.cards.length : cardPositionInDest
        const snapshot = qc.getQueryData<BoardDetail>(boardKeys.detail(boardId))

        moveCard(
          { id: activeId, payload: { source_column_id: sourceColumnId, destination_column_id: destColumn.id, destination_index } },
          { onError: () => qc.setQueryData(boardKeys.detail(boardId), snapshot) }
        )
      }
    } else if (type === "column") {
      // over.id can be a card inside the target column (nested sortable) — resolve to column ID
      const resolvedOverColumnId =
        currentBoard.columns.find(col => col.id === overId)?.id ??
        currentBoard.columns.find(col => col.cards.some(c => c.id === overId))?.id
      if (!resolvedOverColumnId) return

      const oldIndex = currentBoard.columns.findIndex(col => col.id === activeId)
      const newIndex = currentBoard.columns.findIndex(col => col.id === resolvedOverColumnId)
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return

      const reordered = arrayMove([...currentBoard.columns], oldIndex, newIndex)
      const snapshot = qc.getQueryData<BoardDetail>(boardKeys.detail(boardId))

      qc.setQueryData<BoardDetail>(boardKeys.detail(boardId), (old) => {
        if (!old) return old
        return { ...old, columns: reordered }
      })

      moveColumn(
        { id: activeId, payload: { board_id: boardId, destination_index: newIndex } },
        { onError: () => qc.setQueryData(boardKeys.detail(boardId), snapshot) }
      )
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex-1 flex items-center justify-center">
          <div className="size-6 animate-spin rounded-full border-2 border-brand border-t-transparent" />
        </div>
      </div>
    )
  }

  if (isError || !board) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex flex-1 items-center justify-center text-sm text-text-3">
          Could not load board.
        </div>
      </div>
    )
  }

  const activeCardId = activeItem?.type === "card" ? activeItem.data.id : undefined

  const workspace = board.workspace_id ? workspaces?.find(w => w.id === board.workspace_id) : undefined
  const cardCount = board.columns.reduce((n, col) => n + col.cards.length, 0)
  const firstColumn = board.columns[0]
  // Tags used on this board, for the filter menu.
  const boardTags = [
    ...new Map(board.columns.flatMap((col) => col.cards.flatMap((card) => card.tags ?? [])).map((t) => [t.id, t])).values(),
  ].sort((a: Tag, b: Tag) => a.name.localeCompare(b.name))

  return (
    <div className="flex h-full flex-col bg-bg">
      {/* Top bar */}
      <div className={cn("flex h-12 shrink-0 items-center gap-3 pr-5", sidebarOpen ? "pl-5" : "pl-14")}>
        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13.5px] text-text-3">
          {board.workspace_id ? (
            <Link to={`/workspaces/${board.workspace_id}`} className="truncate hover:text-text">
              {workspace?.title ?? "Workspace"}
            </Link>
          ) : (
            <Link to="/dashboard" className="truncate hover:text-text">Dashboard</Link>
          )}
          <span aria-hidden="true" className="text-text-4">/</span>
          <span aria-current="page" className="truncate font-medium text-text">{board.title}</span>
        </nav>
        <button
          onClick={() => setAiPanelOpen(true)}
          className="flex h-7.5 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-[13px] font-medium text-text transition-colors hover:bg-hover"
        >
          <Sparkles size={14} className="text-brand" aria-hidden="true" />
          Ask AI
        </button>
        <BoardActions
          board={{ ...board, column_count: board.columns.length, card_count: cardCount }}
          workspace={workspace}
          onRename={() => setRenamingTitle(true)}
        />
      </div>

      {/* Header */}
      <header className="flex shrink-0 flex-col gap-1.5 px-12 pt-5 pb-4.5">
        <div aria-hidden="true" className="mb-2.5 grid size-10 place-items-center rounded-[10px] bg-brand-soft text-brand">
          <Kanban size={20} />
        </div>
        {renamingTitle ? (
          <InlineRenameInput
            value={board.title}
            label="Board name"
            onCommit={(title) => updateBoard({ id: board.id, data: { title } })}
            onDone={() => setRenamingTitle(false)}
            className="-ml-1.5 h-[44px] max-w-[720px] text-[32px] leading-[1.15] font-[650] tracking-[-0.025em]"
          />
        ) : (
          <h1 className="text-[32px] leading-[1.15] font-[650] tracking-[-0.025em] text-text">{board.title}</h1>
        )}
        {board.description && <p className="text-[15px] leading-normal text-text-2">{board.description}</p>}
      </header>

      {/* Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border-subtle px-12 pb-3.5">
        <div role="tablist" aria-label="View" className="flex gap-0.5">
          {VIEWS.map(({ label, icon: Icon, ready }) =>
            ready ? (
              <button
                key={label}
                role="tab"
                aria-selected="true"
                className="flex h-7.5 items-center gap-1.5 rounded-md bg-hover px-2.5 text-[13px] font-medium text-text"
              >
                <Icon size={14} aria-hidden="true" />
                {label}
              </button>
            ) : (
              <Tooltip key={label}>
                <TooltipTrigger
                  render={
                    <button
                      role="tab"
                      aria-selected="false"
                      aria-disabled="true"
                      className="flex h-7.5 cursor-not-allowed items-center gap-1.5 rounded-md px-2.5 text-[13px] text-text-4"
                    />
                  }
                >
                  <Icon size={14} aria-hidden="true" />
                  {label}
                </TooltipTrigger>
                <TooltipContent side="bottom">Coming soon</TooltipContent>
              </Tooltip>
            )
          )}
        </div>
        <span className="pl-1.5 text-[13px] text-text-3">
          {board.columns.length} {board.columns.length === 1 ? "column" : "columns"} · {cardCount} {cardCount === 1 ? "card" : "cards"}
        </span>
        <div className="flex-1" />
        <TagFilterMenu tags={boardTags} selected={tagFilter} onChange={setTagFilter} />
        {/* Split button: the main part adds a note, the ▾ offers a note or a canvas. */}
        <div className="flex h-7.5 items-stretch rounded-lg bg-ink text-on-ink shadow-[0_1px_2px_rgba(0,0,0,0.12)] has-disabled:opacity-40">
          <button
            onClick={() => firstColumn && createCard({ columnId: firstColumn.id, title: "New card" })}
            disabled={!firstColumn}
            title={firstColumn ? `Add a card to ${firstColumn.title}` : "Add a column first"}
            className="flex items-center gap-1.5 rounded-l-lg pr-2.5 pl-3 text-[13px] font-medium transition-opacity hover:opacity-90"
          >
            <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
            New card
          </button>
          <span aria-hidden="true" className="my-1.5 w-px bg-on-ink/20" />
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={!firstColumn}
              aria-label="More kinds of card"
              className="grid w-7 place-items-center rounded-r-lg transition-opacity hover:opacity-90"
            >
              <ChevronDown size={14} strokeWidth={2.2} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuItem onClick={() => firstColumn && createCard({ columnId: firstColumn.id, title: "New card" })}>
                <FileText />
                <span className="flex flex-col">
                  Note
                  <span className="text-xs text-text-3">A card with a written note</span>
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => firstColumn && newCanvas.create(firstColumn.id)}>
                <Workflow />
                <span className="flex flex-col">
                  Canvas
                  <span className="text-xs text-text-3">A whiteboard for diagrams and sketches</span>
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex flex-1 flex-col overflow-hidden bg-canvas">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragCancel={() => useUIStore.getState().setDragging(false)}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <DragDisabledContext.Provider value={filtering}>
          <SortableContext items={board.columns.map(c => c.id)} strategy={horizontalListSortingStrategy}>
            <div className="flex flex-1 flex-row items-start gap-4 overflow-x-auto px-10 pt-5 pb-8">
              {board.columns.map((column) => (
                <Column
                  key={column.id}
                  column={filtering ? { ...column, cards: filterCardsByTags(column.cards, tagFilter) } : column}
                  boardId={board.id}
                  activeCardId={activeCardId}
                />
              ))}
              <AddColumnButton boardId={board.id} />
              {notePeekOpen && <div aria-hidden="true" className="w-[760px] shrink-0" />}
            </div>
          </SortableContext>
          </DragDisabledContext.Provider>

          <DragOverlay dropAnimation={null}>
            {activeItem?.type === "card" && <DragOverlayCard card={activeItem.data} />}
            {activeItem?.type === "column" && <ColumnDragOverlay column={activeItem.data} />}
          </DragOverlay>
        </DndContext>
      </div>
    </div>
  )
}
