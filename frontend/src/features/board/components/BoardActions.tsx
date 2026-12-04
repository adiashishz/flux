import { useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { Pencil, Pin, PinOff, SquarePen, Trash2 } from "lucide-react"
import { EventBoundary } from "@/components/common/EventBoundary"
import { ActionsMenu, type MenuAction } from "@/components/common/ActionsMenu"
import { ConfirmDeleteDialog, Strong, count } from "@/components/common/ConfirmDeleteDialog"
import { useDeleteBoard, useUpdateBoard } from "@/hooks/queries/useBoards"
import { toast } from "@/store/toast"
import { boardPath } from "@/hooks/useOpenCard"
import { BoardDialog, type BoardDialogWorkspace } from "./BoardDialog"
import type { Board } from "@/types"

export type BoardActionsBoard = Pick<Board, "id" | "title" | "description" | "pinned" | "workspace_id"> & {
  column_count?: number
  card_count?: number
}

interface BoardActionsProps {
  board: BoardActionsBoard
  /** Shown in the Edit board dialog's footer. */
  workspace?: BoardDialogWorkspace | null
  /** Adds “Rename” (F2) when the title can be edited in place here. */
  onRename?: () => void
  align?: "start" | "end"
  triggerClassName?: string
}

/** ⋯ menu for a board: Rename · Edit details · Pin · Delete…, with the dialogs they open. */
export function BoardActions({ board, workspace, onRename, align, triggerClassName }: BoardActionsProps) {
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const { mutate: updateBoard } = useUpdateBoard()
  const { mutate: deleteBoard, isPending: deleting } = useDeleteBoard()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  const actions: MenuAction[] = [
    ...(onRename ? [{ label: "Rename", icon: <Pencil />, role: "rename" as const, onSelect: onRename }] : []),
    { label: "Edit details", icon: <SquarePen />, onSelect: () => setEditOpen(true) },
    {
      label: board.pinned ? "Unpin from sidebar" : "Pin to sidebar",
      icon: board.pinned ? <PinOff /> : <Pin />,
      onSelect: () => updateBoard({ id: board.id, data: { pinned: !board.pinned } }),
    },
    { label: "Delete…", icon: <Trash2 />, role: "delete", separatorBefore: true, onSelect: () => setDeleteOpen(true) },
  ]

  function handleDelete() {
    deleteBoard(board.id, {
      onSuccess: () => {
        setDeleteOpen(false)
        toast.success(`Board “${board.title}” deleted`)
        if (pathname === boardPath(board.id, board.workspace_id)) {
          navigate(board.workspace_id ? `/workspaces/${board.workspace_id}` : "/dashboard")
        }
      },
    })
  }

  const hasCounts = board.column_count !== undefined && board.card_count !== undefined

  return (
    <>
      <ActionsMenu label={`${board.title} actions`} actions={actions} align={align} triggerClassName={triggerClassName} />
      <EventBoundary>
        <BoardDialog open={editOpen} onClose={() => setEditOpen(false)} board={board} workspace={workspace} />
        <ConfirmDeleteDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title={`Delete “${board.title}”?`}
          description={
            hasCounts ? (
              <>
                This deletes the board with its{" "}
                <Strong>
                  {count(board.column_count!, "column")} and {count(board.card_count!, "card")}
                </Strong>
                , including their notes. This can't be undone.
              </>
            ) : (
              "This deletes the board with all its columns, cards and notes. This can't be undone."
            )
          }
          confirmLabel="Delete board"
          onConfirm={handleDelete}
          pending={deleting}
        />
      </EventBoundary>
    </>
  )
}
