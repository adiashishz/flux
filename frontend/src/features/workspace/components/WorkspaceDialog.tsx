import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { WorkspaceTile } from "@/components/common/WorkspaceTile"
import { ColorSwatches } from "@/components/common/ColorSwatches"
import { CancelButton, FieldLabel, SubmitButton } from "@/components/common/dialogParts"
import { useCreateWorkspace, useUpdateWorkspace } from "@/hooks/queries/useWorkspaces"
import { toast } from "@/store/toast"
import type { Workspace, WorkspaceColor } from "@/types"

interface WorkspaceDialogProps {
  open: boolean
  onClose: () => void
  /** Edit this workspace; leave out to create one. */
  workspace?: Pick<Workspace, "id" | "title" | "color"> | null
}

export function WorkspaceDialog({ open, onClose, workspace }: WorkspaceDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-[440px]">
        {/* Mounted per opening, so the fields start from the workspace each time. */}
        <WorkspaceForm onClose={onClose} workspace={workspace} />
      </DialogContent>
    </Dialog>
  )
}

function WorkspaceForm({ onClose, workspace }: Omit<WorkspaceDialogProps, "open">) {
  const editing = !!workspace
  const [title, setTitle] = useState(workspace?.title ?? "")
  const [color, setColor] = useState<WorkspaceColor>(workspace?.color ?? "blue")
  const navigate = useNavigate()
  const create = useCreateWorkspace()
  const update = useUpdateWorkspace()
  const pending = create.isPending || update.isPending

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const name = title.trim()
    if (!name || pending) return
    if (workspace) {
      update.mutate({ id: workspace.id, data: { title: name, color } }, { onSuccess: onClose })
      return
    }
    create.mutate(
      { title: name, color },
      {
        onSuccess: (created) => {
          onClose()
          toast.success(`Workspace “${created.title}” created`, {
            label: "Open",
            run: () => navigate(`/workspaces/${created.id}`),
          })
        },
      },
    )
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-[18px]">
      <DialogHeader>
        <DialogTitle>{editing ? "Edit workspace" : "New workspace"}</DialogTitle>
        {!editing && (
          <DialogDescription>Group related boards, like a team, client, or area of life.</DialogDescription>
        )}
      </DialogHeader>

      <label className="flex flex-col gap-[7px]">
        <FieldLabel>Name</FieldLabel>
        <span className="flex h-[42px] items-center gap-2.5 rounded-[10px] border border-border-strong bg-surface px-3 transition-shadow focus-within:border-brand focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-brand)_15%,transparent)]">
          <WorkspaceTile title={title} color={color} size="md" />
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Research"
            maxLength={255}
            className="min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-text-4"
          />
        </span>
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2">
          <FieldLabel>Color</FieldLabel>
        </legend>
        <ColorSwatches value={color} onChange={setColor} />
      </fieldset>

      <DialogFooter>
        <CancelButton />
        <SubmitButton disabled={!title.trim() || pending} showEnterHint={!editing}>
          {editing ? (pending ? "Saving…" : "Save") : pending ? "Creating…" : "Create workspace"}
        </SubmitButton>
      </DialogFooter>
    </form>
  )
}
