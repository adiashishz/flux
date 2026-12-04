import { useState } from "react"
import { Pencil, SquarePen, Trash2 } from "lucide-react"
import { EventBoundary } from "@/components/common/EventBoundary"
import { ActionsMenu, type MenuAction } from "@/components/common/ActionsMenu"
import { ConfirmDeleteDialog, Strong, count } from "@/components/common/ConfirmDeleteDialog"
import { useDeleteWorkspace } from "@/hooks/queries/useWorkspaces"
import { toast } from "@/store/toast"
import { WorkspaceDialog } from "./WorkspaceDialog"
import type { Workspace } from "@/types"

interface WorkspaceActionsProps {
  workspace: Workspace
  /** Adds “Rename” (F2) when the name can be edited in place here. */
  onRename?: () => void
  onDeleted?: () => void
  align?: "start" | "end"
  triggerClassName?: string
}

/** ⋯ menu for a workspace: Rename · Edit details (name + colour) · Delete…, with their dialogs. */
export function WorkspaceActions({ workspace, onRename, onDeleted, align, triggerClassName }: WorkspaceActionsProps) {
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const { mutate: deleteWorkspace, isPending: deleting } = useDeleteWorkspace()

  const actions: MenuAction[] = [
    ...(onRename ? [{ label: "Rename", icon: <Pencil />, role: "rename" as const, onSelect: onRename }] : []),
    { label: "Edit details", icon: <SquarePen />, onSelect: () => setEditOpen(true) },
    { label: "Delete…", icon: <Trash2 />, role: "delete", separatorBefore: true, onSelect: () => setDeleteOpen(true) },
  ]

  function handleDelete() {
    deleteWorkspace(workspace.id, {
      onSuccess: () => {
        setDeleteOpen(false)
        toast.success(`Workspace “${workspace.title}” deleted`)
        onDeleted?.()
      },
    })
  }

  return (
    <>
      <ActionsMenu
        label={`${workspace.title} actions`}
        actions={actions}
        align={align}
        triggerClassName={triggerClassName}
      />
      <EventBoundary>
        <WorkspaceDialog open={editOpen} onClose={() => setEditOpen(false)} workspace={workspace} />
        <ConfirmDeleteDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title={`Delete “${workspace.title}”?`}
          description={
            workspace.board_count > 0 ? (
              <>
                This deletes the workspace with its <Strong>{count(workspace.board_count, "board")}</Strong>, including
                their columns, cards and notes. This can't be undone.
              </>
            ) : (
              "This deletes the workspace. It has no boards. This can't be undone."
            )
          }
          confirmLabel="Delete workspace"
          onConfirm={handleDelete}
          pending={deleting}
        />
      </EventBoundary>
    </>
  )
}
