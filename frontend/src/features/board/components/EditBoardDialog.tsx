import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useUpdateBoard } from "@/hooks/queries/useBoards"
import type { Board } from "@/types"

interface EditBoardDialogProps {
  board: Board | null
  onClose: () => void
}

export function EditBoardDialog({ board, onClose }: EditBoardDialogProps) {
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const { mutate: updateBoard, isPending } = useUpdateBoard()

  useEffect(() => {
    if (board) {
      setTitle(board.title)
      setDescription(board.description ?? "")
    }
  }, [board])

  function handleSave() {
    if (!board || !title.trim()) return
    updateBoard(
      { id: board.id, data: { title: title.trim(), description: description.trim() } },
      { onSuccess: onClose }
    )
  }

  return (
    <Dialog open={!!board} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Board</DialogTitle>
        </DialogHeader>
        <Input
          placeholder="Board title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSave()}
          autoFocus
        />
        <textarea
          placeholder="Description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground"
        />
        <DialogFooter>
          <button
            onClick={onClose}
            className="h-8 rounded-lg px-3 text-[13px] text-text-2 transition-colors hover:bg-hover hover:text-text"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isPending || !title.trim()}
            className="h-8 rounded-lg bg-ink px-3 text-[13px] font-medium text-on-ink transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {isPending ? "Saving…" : "Save"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
