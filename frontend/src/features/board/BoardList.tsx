import { useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { useUIStore } from "@/store/ui"
import { Plus, Kanban, MoreHorizontal, Pencil, Trash2 } from "lucide-react"
import { usePageTitle } from "@/hooks/usePageTitle"
import {
  DndContext,
  DragOverlay,
  closestCenter,
  useSensor,
  useSensors,
  PointerSensor,
  type DragStartEvent,
  type DragEndEvent,
} from "@dnd-kit/core"
import { SortableContext, useSortable, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { useQueryClient } from "@tanstack/react-query"
import { CreateBoardDialog } from "./components/CreateBoardDialog"
import { EditBoardDialog } from "./components/EditBoardDialog"
import { BoardRow } from "./components/BoardRow"
import { cn } from "@/utils/cn"
import { useBoards, useDeleteBoard, useMoveBoard, boardKeys } from "@/hooks/queries/useBoards"
import { useWorkspace } from "@/hooks/queries/useWorkspaces"
import { workspaceKeys } from "@/hooks/queries/useWorkspaces"
import type { Board } from "@/types"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

interface SortableBoardRowProps {
  board: Board
  href: string
  onEdit: (board: Board) => void
  onDelete: (id: string) => void
  isDraggingOverlay?: boolean
}

function SortableBoardRow({ board, href, onEdit, onDelete, isDraggingOverlay }: SortableBoardRowProps) {
  const navigate = useNavigate()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: board.id })
  const style = { transform: CSS.Transform.toString(transform), transition }

  return (
    <BoardRow
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      board={board}
      onOpen={() => navigate(href)}
      dimmed={isDragging || isDraggingOverlay}
      className="border-t border-border-subtle bg-surface first:border-t-0"
      actions={
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`${board.title} options`}
            className="grid size-7 place-items-center rounded-md text-text-3 transition-colors hover:bg-active hover:text-text"
          >
            <MoreHorizontal size={15} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-36">
            <DropdownMenuItem onClick={() => onEdit(board)}>
              <Pencil /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => onDelete(board.id)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      }
    />
  )
}

export function BoardList() {
  const { workspaceId } = useParams<{ workspaceId?: string }>()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingBoard, setEditingBoard] = useState<Board | null>(null)
  const [activeBoard, setActiveBoard] = useState<Board | null>(null)

  const sidebarOpen = useUIStore((s) => s.sidebarOpen)
  const { mutate: deleteBoard } = useDeleteBoard()
  const { mutate: moveBoard } = useMoveBoard(workspaceId)
  const qc = useQueryClient()

  const { data: personalBoards, isLoading: personalLoading } = useBoards()
  const { data: workspace, isLoading: workspaceLoading } = useWorkspace(workspaceId)

  const isWorkspaceMode = !!workspaceId
  const boards: Board[] = isWorkspaceMode ? (workspace?.boards ?? []) : (personalBoards ?? [])
  const isLoading = isWorkspaceMode ? workspaceLoading : personalLoading
  const title = isWorkspaceMode ? (workspace?.title ?? "Loading…") : "My Boards"

  const queryKey = isWorkspaceMode ? workspaceKeys.detail(workspaceId!) : boardKeys.all

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))

  function boardHref(boardId: string) {
    return isWorkspaceMode
      ? `/workspaces/${workspaceId}/boards/${boardId}`
      : `/boards/${boardId}`
  }

  function handleDragStart(event: DragStartEvent) {
    const dragged = boards.find(b => b.id === event.active.id)
    if (dragged) setActiveBoard(dragged)
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    setActiveBoard(null)

    if (!over || active.id === over.id) return

    const oldIndex = boards.findIndex(b => b.id === active.id)
    const newIndex = boards.findIndex(b => b.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return

    const reordered = arrayMove([...boards], oldIndex, newIndex)
    const snapshot = qc.getQueryData(queryKey)

    if (isWorkspaceMode) {
      qc.setQueryData(workspaceKeys.detail(workspaceId!), (old: typeof workspace) => {
        if (!old) return old
        return { ...old, boards: reordered }
      })
    } else {
      qc.setQueryData(boardKeys.all, reordered)
    }

    moveBoard(
      { id: active.id as string, payload: { destination_index: newIndex } },
      { onError: () => qc.setQueryData(queryKey, snapshot) }
    )
  }

  usePageTitle(title)

  return (
    <div className="flex h-full flex-col bg-bg">
      <div className="flex-1 overflow-y-auto">
        <div className={cn("mx-auto w-full max-w-[1120px] pt-14 pb-16", sidebarOpen ? "px-10" : "px-16")}>
        <header className="mb-7 flex flex-wrap items-end gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <h1 className="text-[34px] leading-[1.15] font-[650] tracking-[-0.028em] text-text">{title}</h1>
            <p className="text-[15px] text-text-2">
              {isLoading
                ? "\u00a0"
                : isWorkspaceMode
                  ? `${boards.length} ${boards.length === 1 ? "board" : "boards"}`
                  : `${boards.length} ${boards.length === 1 ? "board that isn't" : "boards that aren't"} in a workspace`}
            </p>
          </div>
          <button
            onClick={() => setDialogOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-ink px-3 text-[13px] font-medium text-on-ink shadow-[0_1px_2px_rgba(0,0,0,0.12)] transition-opacity hover:opacity-90"
          >
            <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
            New board
          </button>
        </header>

        {isLoading ? (
          <div className="overflow-hidden rounded-[14px] border border-border">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse border-t border-border-subtle bg-surface first:border-t-0" />
            ))}
          </div>
        ) : boards.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-[14px] border border-dashed border-border-strong px-6 py-14 text-center">
            <span aria-hidden="true" className="grid size-10 place-items-center rounded-[10px] bg-brand-soft text-brand">
              <Kanban size={20} />
            </span>
            <p className="text-[15px] font-medium text-text">No boards yet</p>
            <p className="max-w-sm text-[13px] text-text-2">Boards hold columns of cards, and every card can grow into a full note.</p>
            <button
              onClick={() => setDialogOpen(true)}
              className="mt-1 flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-[13px] font-medium text-text hover:bg-hover"
            >
              <Plus size={14} aria-hidden="true" /> Create a board
            </button>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={boards.map(b => b.id)} strategy={verticalListSortingStrategy}>
              <div className="overflow-hidden rounded-[14px] border border-border">
                {boards.map((board) => (
                  <SortableBoardRow
                    key={board.id}
                    board={board}
                    href={boardHref(board.id)}
                    onEdit={setEditingBoard}
                    onDelete={deleteBoard}
                    isDraggingOverlay={board.id === activeBoard?.id}
                  />
                ))}
              </div>
            </SortableContext>

            <DragOverlay dropAnimation={null}>
              {activeBoard && (
                <BoardRow
                  board={activeBoard}
                  onOpen={() => {}}
                  className="cursor-grabbing rounded-[10px] border border-border-strong bg-surface shadow-xl"
                />
              )}
            </DragOverlay>
          </DndContext>
        )}
        </div>
      </div>

      <CreateBoardDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        workspaceId={workspaceId}
      />
      <EditBoardDialog
        board={editingBoard}
        onClose={() => setEditingBoard(null)}
      />
    </div>
  )
}
