import { cn } from "@/lib/utils"
import { TAG_TONES } from "./tagTones"
import type { Tag } from "@/types"

export function TagChip({ tag, className }: { tag: Pick<Tag, "name" | "color">; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center truncate rounded-[5px] px-1.75 py-0.5 text-[11.5px] font-medium",
        TAG_TONES[tag.color].chip,
        className
      )}
    >
      {tag.name}
    </span>
  )
}
