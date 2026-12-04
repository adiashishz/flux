import { TAG_TONES } from "@/features/tags/tagTones"
import { cn } from "@/utils/cn"
import type { WorkspaceColor } from "@/types"

/** Display names for the shared palette, in the order the design shows them. */
export const COLOR_OPTIONS: { value: WorkspaceColor; label: string; ring: string }[] = [
  { value: "blue", label: "Indigo", ring: "ring-tag-blue-ink" },
  { value: "green", label: "Green", ring: "ring-tag-green-ink" },
  { value: "amber", label: "Amber", ring: "ring-tag-amber-ink" },
  { value: "purple", label: "Violet", ring: "ring-tag-purple-ink" },
  { value: "red", label: "Rose", ring: "ring-tag-red-ink" },
  { value: "gray", label: "Gray", ring: "ring-tag-gray-ink" },
]

interface ColorSwatchesProps {
  value: WorkspaceColor
  onChange: (color: WorkspaceColor) => void
}

export function ColorSwatches({ value, onChange }: ColorSwatchesProps) {
  return (
    <div className="flex gap-2">
      {COLOR_OPTIONS.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-label={option.label}
            aria-pressed={selected}
            title={option.label}
            onClick={() => onChange(option.value)}
            className={cn(
              "grid size-7 place-items-center rounded-lg ring-offset-2 ring-offset-popover transition-shadow outline-none focus-visible:ring-2 focus-visible:ring-ring",
              TAG_TONES[option.value].chip,
              selected && cn("ring-2", option.ring),
            )}
          >
            <span className={cn("size-2.5 rounded-full", TAG_TONES[option.value].dot)} />
          </button>
        )
      })}
    </div>
  )
}
