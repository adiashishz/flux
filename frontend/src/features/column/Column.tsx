import { useState, useContext } from "react"
import { Pencil, Plus, Trash2, Workflow } from "lucide-react"
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { useDroppable } from "@dnd-kit/core"
import { CSS } from "@dnd-kit/utilities"
import { CardList } from "@/features/card/CardList"
import { DragDisabledContext } from "@/features/board/dragContext"
import { ActionsMenu } from "@/components/common/ActionsMenu"
import { ConfirmDeleteDialog, Strong, count } from "@/components/common/ConfirmDeleteDialog"
import { InlineRenameInput } from "@/components/common/InlineRenameInput"
import { toast } from "@/store/toast"
import { useDeleteColumn, useUpdateColumn } from "@/hooks/queries/useBoards"
import { useCreateCard } from "@/hooks/queries/useCards"
import { useNewCanvas } from "@/features/canvas/useNewCanvas"
import { cn } from "@/lib/utils"
import type { Column as ColumnType, Card } from "@/types"

interface ColumnProps {
  column: ColumnType & { cards: Card[] }
  boardId: string
  activeCardId?: string
}

export function Column({ column, boardId, activeCardId }: ColumnProps) {
  const { mutate: deleteColumn, isPending: deleting } = useDeleteColumn(boardId)
  const { mutate: updateColumn } = useUpdateColumn(boardId)
  const { mutate: createCard } = useCreateCard(boardId)
  const newCanvas = useNewCanvas(boardId)

  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const dragDisabled = useContext(DragDisabledContext)
  const {
    attributes,
    listeners,
    setNodeRef: setColumnRef,
    transform,
    transition,
    isDragging: isColumnDragging,
  } = useSortable({ id: column.id, data: { type: "column" }, disabled: dragDisabled })

  const colStyle = { transform: CSS.Transform.toString(transform), transition }

  const { setNodeRef: setDropRef } = useDroppable({ id: column.id })

  // The server's count: the cards shown may be narrowed by the board's tag filter.
  const cardTotal = column.card_count ?? column.cards.length

  function handleDelete() {
    deleteColumn(column.id, {
      onSuccess: () => {
        setConfirmDelete(false)
        toast.success(`Column “${column.title}” deleted`)
      },
    })
  }

  function addCard() {
    createCard({ columnId: column.id, title: "New card" })
  }

  return (
    <section
      ref={setColumnRef}
      style={colStyle}
      aria-label={column.title}
      className={cn("flex max-h-full w-72 shrink-0 flex-col gap-2", isColumnDragging && "opacity-40")}
    >
      {/* Header — drag handle for column */}
      <div
        className="flex h-8 cursor-grab items-center gap-2 px-1.5 active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-text-4" />
        {editing ? (
          <InlineRenameInput
            value={column.title}
            label="Column name"
            onCommit={(title) => updateColumn({ id: column.id, data: { title } })}
            onDone={() => setEditing(false)}
            className="h-6.5 text-[13.5px] font-semibold"
          />
        ) : (
          <h2
            className="truncate text-[13.5px] font-semibold text-text"
            onClick={() => setEditing(true)}
            title="Click to rename"
          >
            {column.title}
          </h2>
        )}
        {!editing && <span className="text-[12.5px] text-text-3">{column.cards.length}</span>}
        <div className="flex-1" />
        <button
          aria-label={`Add card to ${column.title}`}
          onClick={addCard}
          onPointerDown={(e) => e.stopPropagation()}
          className="grid size-6.5 place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text"
        >
          <Plus size={14} />
        </button>
        <ActionsMenu
          label={`${column.title} actions`}
          iconSize={14}
          triggerClassName="size-6.5 rounded-md"
          actions={[
            { label: "Rename", icon: <Pencil />, role: "rename", onSelect: () => setEditing(true) },
            { label: "New canvas", icon: <Workflow />, onSelect: () => newCanvas.create(column.id) },
            {
              label: "Delete…",
              icon: <Trash2 />,
              role: "delete",
              separatorBefore: true,
              onSelect: () => setConfirmDelete(true),
            },
          ]}
        />
      </div>
      <ConfirmDeleteDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete “${column.title}”?`}
        description={
          cardTotal > 0 ? (
            <>
              This deletes the column with its <Strong>{count(cardTotal, "card")}</Strong>, including their notes. This
              can't be undone.
            </>
          ) : (
            "This deletes the empty column. This can't be undone."
          )
        }
        confirmLabel="Delete column"
        onConfirm={handleDelete}
        pending={deleting}
      />

      {/* Cards — droppable area */}
      <div ref={setDropRef} className="min-h-2 flex-1 overflow-y-auto">
        <SortableContext items={column.cards.map(c => c.id)} strategy={verticalListSortingStrategy}>
          <CardList cards={column.cards} boardId={boardId} activeCardId={activeCardId} />
        </SortableContext>
      </div>

      <button
        onClick={addCard}
        className="flex h-8 items-center gap-2 rounded-lg px-2 text-left text-[13px] text-text-3 transition-colors hover:bg-hover hover:text-text"
      >
        <Plus size={14} />
        New card
      </button>
    </section>
  )
}
