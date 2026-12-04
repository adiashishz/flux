import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { WorkspaceTile } from "@/components/common/WorkspaceTile"
import { CancelButton, FieldLabel, SubmitButton, fieldClass } from "@/components/common/dialogParts"
import { useCreatePersonalBoard, useUpdateBoard } from "@/hooks/queries/useBoards"
import { useCreateBoard } from "@/hooks/queries/useWorkspaces"
import { toast } from "@/store/toast"
import { boardPath } from "@/hooks/useOpenCard"
import { cn } from "@/utils/cn"
import type { Board, BoardTemplate, Workspace } from "@/types"

export type BoardDialogWorkspace = Pick<Workspace, "id" | "title" | "color">

interface BoardDialogProps {
  open: boolean
  onClose: () => void
  /** Edit this board; leave out to create one. */
  board?: Pick<Board, "id" | "title" | "description"> | null
  /** Where the board lives (or will be created); null or missing means My Boards. */
  workspace?: BoardDialogWorkspace | null
}

const TEMPLATES: { value: BoardTemplate; label: string; hint: string }[] = [
  { value: "simple", label: "Simple", hint: "To do · In progress · Done" },
  { value: "empty", label: "Empty", hint: "Add columns yourself" },
]

/** New board and Edit board share this layout; editing drops “Start with” and reads “Save”. */
export function BoardDialog({ open, onClose, board, workspace }: BoardDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-[440px]">
        {/* Mounted per opening, so the fields start from the board each time. */}
        <BoardForm onClose={onClose} board={board} workspace={workspace} />
      </DialogContent>
    </Dialog>
  )
}

function BoardForm({ onClose, board, workspace }: Omit<BoardDialogProps, "open">) {
  const editing = !!board
  const [title, setTitle] = useState(board?.title ?? "")
  const [description, setDescription] = useState(board?.description ?? "")
  const [template, setTemplate] = useState<BoardTemplate>("simple")
  const navigate = useNavigate()

  const createPersonal = useCreatePersonalBoard()
  const createInWorkspace = useCreateBoard(workspace?.id ?? "")
  const update = useUpdateBoard()
  const pending = createPersonal.isPending || createInWorkspace.isPending || update.isPending

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const name = title.trim()
    if (!name || pending) return
    if (board) {
      update.mutate({ id: board.id, data: { title: name, description: description.trim() } }, { onSuccess: onClose })
      return
    }
    const create = workspace ? createInWorkspace : createPersonal
    create.mutate(
      { title: name, description: description.trim() || undefined, template },
      {
        onSuccess: (created) => {
          onClose()
          toast.success(`Board “${created.title}” created`, {
            label: "Open",
            run: () => navigate(boardPath(created.id, created.workspace_id)),
          })
        },
      },
    )
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{editing ? "Edit board" : "New board"}</DialogTitle>
      </DialogHeader>

      <label className="flex flex-col gap-[7px]">
        <FieldLabel>Title</FieldLabel>
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Q1 Roadmap"
          maxLength={255}
          className={cn(fieldClass, "h-[42px]")}
        />
      </label>

      <label className="flex flex-col gap-[7px]">
        <FieldLabel optional>Description</FieldLabel>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={(e) => {
            // ⌘/Ctrl+Enter submits from the textarea; plain Enter adds a line.
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit()
          }}
          placeholder="What is this board for?"
          className={cn(fieldClass, "resize-none py-2.5 text-[14px] leading-normal")}
        />
      </label>

      {!editing && (
        <fieldset>
          <legend className="mb-2">
            <FieldLabel>Start with</FieldLabel>
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {TEMPLATES.map((t) => {
              const selected = template === t.value
              return (
                <button
                  key={t.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setTemplate(t.value)}
                  className={cn(
                    "flex flex-col gap-[3px] rounded-[10px] border px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selected ? "border-brand bg-brand-soft/60" : "border-border-strong bg-surface hover:bg-hover",
                  )}
                >
                  <span className="text-[13.5px] font-[550] text-text">{t.label}</span>
                  <span className="text-xs text-text-2">{t.hint}</span>
                </button>
              )
            })}
          </div>
        </fieldset>
      )}

      <DialogFooter>
        <span className="inline-flex flex-1 items-center gap-1.5 text-[12.5px] text-text-2">
          {workspace ? (
            <>
              <WorkspaceTile title={workspace.title} color={workspace.color} size="xs" />
              in {workspace.title}
            </>
          ) : (
            "in My Boards"
          )}
        </span>
        <CancelButton />
        <SubmitButton disabled={!title.trim() || pending}>
          {editing ? (pending ? "Saving…" : "Save") : pending ? "Creating…" : "Create board"}
        </SubmitButton>
      </DialogFooter>
    </form>
  )
}
