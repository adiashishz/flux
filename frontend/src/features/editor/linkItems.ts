import type { MenuItem } from "./components/SuggestionMenu"
import { cardPlace } from "@/utils/cardPlace"
import type { SearchResult } from "@/types"

export type LinkItem = MenuItem &
  ({ kind: "card"; cardId: string; title: string } | { kind: "create"; title: string })

const LIMIT = 6

/** Items for the [[ menu: matching cards (never the note itself), then "New card “…”" when there's a query
 *  ("New note “…”" from a standalone note, whose column is null). */
export function buildLinkItems(
  results: Omit<SearchResult, "score">[],
  query: string,
  currentCardId: string,
  columnTitle: string | null
): LinkItem[] {
  const items: LinkItem[] = results
    .filter((r) => r.id !== currentCardId)
    .slice(0, LIMIT)
    .map((r) => ({
      kind: "card",
      key: r.id,
      cardId: r.id,
      title: r.title,
      label: r.title,
      detail: cardPlace(r),
      group: "Link to note",
    }))
  const title = query.trim()
  if (title) {
    items.push(
      columnTitle === null
        ? { kind: "create", key: "create", title, label: `New note “${title}”`, detail: "in Notes", group: "Create" }
        : { kind: "create", key: "create", title, label: `New card “${title}”`, detail: `in ${columnTitle}`, group: "Create" }
    )
  }
  return items
}
