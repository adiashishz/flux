import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useCreateWorkspace } from "@/hooks/queries/useWorkspaces"

interface CreateWorkspaceDialogProps {
  open: boolean
  onClose: () => void
}

export function CreateWorkspaceDialog({ open, onClose }: CreateWorkspaceDialogProps) {
  const [title, setTitle] = useState("")
  const { mutate: createWorkspace, isPending } = useCreateWorkspace()

  function handleCreate() {
    if (!title.trim()) return
    createWorkspace(title.trim(), {
      onSuccess: () => {
        setTitle("")
        onClose()
      },
    })
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New Workspace</DialogTitle>
        </DialogHeader>
        <Input
          placeholder="Workspace name"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleCreate()}
          autoFocus
        />
        <DialogFooter>
          <button
            onClick={onClose}
            className="h-8 rounded-lg px-3 text-[13px] text-text-2 transition-colors hover:bg-hover hover:text-text"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={isPending || !title.trim()}
            className="h-8 rounded-lg bg-ink px-3 text-[13px] font-medium text-on-ink transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {isPending ? "Creating…" : "Create"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
