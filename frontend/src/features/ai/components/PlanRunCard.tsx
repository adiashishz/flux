import { AlertTriangle, Check, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { PlanRun } from "@/types"
import { groupByDay, isActive, stepLabel } from "../planState"

interface PlanRunCardProps {
  run: PlanRun | undefined
  starting: boolean
  error: string | null
  onOpenCard: (cardId: string) => void
  onRetry: () => void
  onDismiss: () => void
}

export function PlanRunCard({ run, starting, error, onOpenCard, onRetry, onDismiss }: PlanRunCardProps) {
  if (error) {
    return (
      <div className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger-ink">
        <p>{error}</p>
        <Button size="sm" variant="outline" className="mt-2" onClick={onDismiss}>
          Dismiss
        </Button>
      </div>
    )
  }

  if (starting && !run) {
    return (
      <p className="flex items-center gap-2 text-sm text-text-3">
        <Loader2 size={14} className="animate-spin" /> Starting...
      </p>
    )
  }
  if (!run) return null

  const result = run.result
  return (
    <div className="rounded-lg border border-border bg-canvas p-3 text-sm">
      <ul className="flex flex-col gap-1">
        {run.steps.map((step) => (
          <li key={step.name} className="flex items-center gap-2 text-text-2">
            {step.status === "running" && <Loader2 size={12} className="animate-spin" />}
            {step.status === "done" && <Check size={12} className="text-success" />}
            {step.status === "failed" && <AlertTriangle size={12} className="text-danger" />}
            <span>{stepLabel(step.name)}</span>
            {step.detail && step.detail !== "ok" && <span className="text-xs text-text-3">({step.detail})</span>}
          </li>
        ))}
        {isActive(run) && run.steps.length === 0 && (
          <li className="flex items-center gap-2 text-text-3">
            <Loader2 size={12} className="animate-spin" /> Waiting for a worker...
          </li>
        )}
      </ul>

      {run.status === "failed" && (
        <div className="mt-2">
          <p className="text-danger-ink">{run.error_message || "The plan failed."}</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" onClick={onRetry}>
              Try again
            </Button>
            <Button size="sm" variant="outline" onClick={onDismiss}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {run.status === "succeeded" && result && (
        <div className="mt-3">
          <p className="text-text">{result.summary}</p>
          <div className="mt-2 flex flex-col gap-1.5">
            {groupByDay(result.items).map((group) => (
              <div key={group.day}>
                <p className="text-xs font-semibold text-text-3">{group.day}</p>
                {group.items.map((item) => (
                  <p key={item.card_id} className="text-text">
                    {item.title}
                  </p>
                ))}
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <Button size="sm" onClick={() => onOpenCard(result.card_id)}>
              Open plan card
            </Button>
            <Button size="sm" variant="outline" onClick={onDismiss}>
              Dismiss
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
