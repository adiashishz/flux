import type { ColumnStatus } from "@/types"

/** Fixed order and colours for card status everywhere on the dashboard (never re-ordered or cycled). */
export const STATUS_META: { key: ColumnStatus; label: string; fill: string }[] = [
  { key: "todo", label: "To do", fill: "bg-status-todo" },
  { key: "in_progress", label: "In progress", fill: "bg-status-progress" },
  { key: "review", label: "Review", fill: "bg-status-review" },
  { key: "done", label: "Done", fill: "bg-status-done" },
]
