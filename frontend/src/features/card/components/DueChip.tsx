import { CalendarDays } from "lucide-react"
import { cn } from "@/lib/utils"
import { dueDescription, dueStatus, type DueTone } from "@/utils/dueDate"

export const DUE_TONE_CLASSES: Record<DueTone, string> = {
  overdue: "bg-danger-soft text-danger-ink",
  today: "bg-brand-soft text-brand-ink",
  soon: "bg-hover text-text-2",
  later: "bg-hover text-text-2",
}

/** "Today" / "Fri" / "Nov 24" chip coloured by how close the due date is. */
export function DueChip({ date, className }: { date: string; className?: string }) {
  const status = dueStatus(date)
  if (!status) return null
  const description = dueDescription(date)
  return (
    <span
      title={description}
      aria-label={description}
      className={cn(
        "inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[11.5px] font-medium",
        DUE_TONE_CLASSES[status.tone],
        className
      )}
    >
      <CalendarDays size={11} strokeWidth={2} aria-hidden="true" />
      {status.label}
    </span>
  )
}
