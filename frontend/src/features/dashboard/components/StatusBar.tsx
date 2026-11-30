import { cn } from "@/lib/utils"
import { STATUS_META } from "../status"
import type { StatusCounts } from "@/types"

interface StatusBarProps {
  counts: StatusCounts
  /** Names the bar for screen readers, e.g. the board or workspace. */
  label: string
  className?: string
}

/** A stacked bar of cards by status: segments sized by count, 2px gaps, hover for the count. */
export function StatusBar({ counts, label, className }: StatusBarProps) {
  const total = STATUS_META.reduce((n, s) => n + counts[s.key], 0)
  const description = `${label}: ${STATUS_META.map((s) => `${counts[s.key]} ${s.label.toLowerCase()}`).join(", ")}`

  return (
    <div role="img" aria-label={description} className={cn("flex gap-0.5", className)}>
      {total === 0 ? (
        <span className="flex-1 rounded-[3px] bg-border-subtle" title="No cards yet" />
      ) : (
        STATUS_META.filter((s) => counts[s.key] > 0).map((s) => (
          <span
            key={s.key}
            title={`${s.label}: ${counts[s.key]}`}
            style={{ flex: `${counts[s.key]} 1 0` }}
            className={cn("min-w-1 rounded-[3px] transition-opacity hover:opacity-80", s.fill)}
          />
        ))
      )}
    </div>
  )
}
