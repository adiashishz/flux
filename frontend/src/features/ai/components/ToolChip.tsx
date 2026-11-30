import { AlertTriangle, Check, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ToolActivity } from "../chatState"

function describe(tool: ToolActivity): string {
  const title = (tool.result?.title ?? tool.input.title) as string | undefined
  switch (tool.name) {
    case "list_boards":
      return "Looked up your boards"
    case "get_board":
      return "Read a board"
    case "search_cards":
      return `Searched for "${String(tool.input.query ?? "")}"`
    case "create_card":
      return `Created "${title ?? "card"}"`
    case "update_card":
      return `Updated "${title ?? "card"}"`
    case "move_card":
      return `Moved "${title ?? "card"}"`
    case "delete_card":
      return "Asked you to confirm a deletion"
    default:
      return tool.name
  }
}

export function ToolChip({ tool }: { tool: ToolActivity }) {
  const failure = tool.status === "error" ? String(tool.result?.error ?? "Failed") : undefined
  return (
    <span
      title={failure}
      className={cn(
        "inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-[12.5px]",
        tool.status === "error" ? "border-danger/30 bg-danger-soft text-danger-ink" : "border-border bg-raised text-text-2"
      )}
    >
      {tool.status === "running" && <Loader2 size={12} className="animate-spin" />}
      {tool.status === "ok" && <Check size={12} className="text-success" />}
      {tool.status === "error" && <AlertTriangle size={12} />}
      {describe(tool)}
    </span>
  )
}
