import { Plus } from "lucide-react"
import { useCreateColumn } from "@/hooks/queries/useBoards"

export function AddColumnButton({ boardId }: { boardId: string }) {
  const { mutate: createColumn } = useCreateColumn(boardId)

  return (
    <button
      onClick={() => createColumn("New column")}
      className="flex h-10 w-60 shrink-0 items-center justify-center gap-2 rounded-[10px] border border-dashed border-border-strong text-[13px] text-text-3 transition-colors hover:border-text-3 hover:text-text"
    >
      <Plus size={14} />
      Add column
    </button>
  )
}
