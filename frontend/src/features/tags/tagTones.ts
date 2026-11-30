import type { TagColor } from "@/types"

export const TAG_COLORS: TagColor[] = ["blue", "purple", "green", "amber", "red", "gray"]

/** Chip classes per tag colour (tokens in index.css, light + dark). Written out so Tailwind sees them. */
export const TAG_TONES: Record<TagColor, { chip: string; dot: string }> = {
  blue: { chip: "bg-tag-blue-bg text-tag-blue-ink", dot: "bg-tag-blue-ink" },
  purple: { chip: "bg-tag-purple-bg text-tag-purple-ink", dot: "bg-tag-purple-ink" },
  green: { chip: "bg-tag-green-bg text-tag-green-ink", dot: "bg-tag-green-ink" },
  amber: { chip: "bg-tag-amber-bg text-tag-amber-ink", dot: "bg-tag-amber-ink" },
  red: { chip: "bg-tag-red-bg text-tag-red-ink", dot: "bg-tag-red-ink" },
  gray: { chip: "bg-tag-gray-bg text-tag-gray-ink", dot: "bg-tag-gray-ink" },
}
