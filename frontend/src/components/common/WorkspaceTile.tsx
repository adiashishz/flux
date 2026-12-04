import { TAG_TONES } from "@/features/tags/tagTones"
import { cn } from "@/utils/cn"
import type { WorkspaceColor } from "@/types"

const SIZES = {
  xs: "size-4 rounded-[4px] text-[9.5px]",
  sm: "size-4.5 rounded-[5px] text-[10.5px]",
  md: "size-[22px] rounded-[6px] text-[12px]",
} as const

interface WorkspaceTileProps {
  title: string
  color: WorkspaceColor | null | undefined
  size?: keyof typeof SIZES
  className?: string
}

/** The workspace's initial on its colour. Decorative: always next to the workspace name. */
export function WorkspaceTile({ title, color, size = "sm", className }: WorkspaceTileProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center font-bold",
        TAG_TONES[color ?? "blue"].chip,
        SIZES[size],
        className,
      )}
    >
      {title.trim().charAt(0).toUpperCase() || "·"}
    </span>
  )
}
