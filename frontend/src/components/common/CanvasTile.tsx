import { Workflow } from "lucide-react"
import { cn } from "@/lib/utils"

/** The violet mark of a canvas card (board cards, the canvas top bar, search, links). */
export function CanvasTile({ size = 22, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("grid shrink-0 place-items-center rounded-md bg-tag-purple-bg text-tag-purple-ink", className)}
      style={{ width: size, height: size }}
    >
      <Workflow size={Math.round(size * 0.6)} strokeWidth={1.9} />
    </span>
  )
}
