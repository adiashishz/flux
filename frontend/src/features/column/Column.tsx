import { useState, useRef, useEffect, useContext } from "react"
import { MoreHorizontal, Plus } from "lucide-react"
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { useDroppable } from "@dnd-kit/core"
import { CSS } from "@dnd-kit/utilities"
import { CardList } from "@/features/card/CardList"
import { DragDisabledContext } from "@/features/board/dragContext"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useDeleteColumn, useUpdateColumn } from "@/hooks/queries/useBoards"
import { useCreateCard } from "@/hooks/queries/useCards"
import { cn } from "@/lib/utils"
import type { Column as ColumnType, Card } from "@/types"

interface ColumnProps {
  column: ColumnType & { cards: Card[] }
  boardId: string
  activeCardId?: string
}

export function Column({ column, boardId, activeCardId }: ColumnProps) {
  const { mutate: deleteColumn } = useDeleteColumn(boardId)
  const { mutate: updateColumn } = useUpdateColumn(boardId)
  const { mutate: createCard } = useCreateCard(boardId)

  const [editing, setEditing] = useState(false)
  const [titleValue, setTitleValue] = useState(column.title)
  const inputRef = useRef<HTMLInputElement>(null)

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

  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  function commitTitle() {
    const trimmed = titleValue.trim()
    if (trimmed && trimmed !== column.title) {
      updateColumn({ id: column.id, data: { title: trimmed } })
    } else {
      setTitleValue(column.title)
    }
    setEditing(false)
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") commitTitle()
    if (e.key === "Escape") { setTitleValue(column.title); setEditing(false) }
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
          <input
            ref={inputRef}
            value={titleValue}
            aria-label="Column name"
            onChange={(e) => setTitleValue(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={handleKeyDown}
            onPointerDown={(e) => e.stopPropagation()}
            className="w-full min-w-0 rounded bg-surface px-1 text-[13.5px] font-semibold text-text outline-none ring-1 ring-brand"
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
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`${column.title} options`}
            className="grid size-6.5 place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <MoreHorizontal size={14} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-36">
            <DropdownMenuItem onClick={() => setEditing(true)}>Rename</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => deleteColumn(column.id)}>
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Cards — droppable area */}
      <div ref={setDropRef} className="min-h-2 flex-1 overflow-y-auto">
        <SortableContext items={column.cards.map(c => c.id)} strategy={verticalListSortingStrategy}>
          <CardList cards={column.cards} activeCardId={activeCardId} />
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
