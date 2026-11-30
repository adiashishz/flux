import type { Card, Tag } from "@/types"

/** Cards that have any of the chosen tags; every card when none are chosen. */
export function filterCardsByTags<T extends Pick<Card, "tags">>(cards: T[], tagIds: string[]): T[] {
  if (tagIds.length === 0) return cards
  const wanted = new Set(tagIds)
  return cards.filter((card) => card.tags.some((tag) => wanted.has(tag.id)))
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ")

/** Tags matching the typed text, and whether to offer "Create “text”" (no exact match, ignoring case). */
export function matchTags(tags: Tag[], query: string): { matches: Tag[]; canCreate: boolean } {
  const q = norm(query)
  if (!q) return { matches: tags, canCreate: false }
  return {
    matches: tags.filter((tag) => norm(tag.name).includes(q)),
    canCreate: q.length <= 40 && !tags.some((tag) => norm(tag.name) === q),
  }
}
