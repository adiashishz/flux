export interface JSONNode {
  type?: string
  attrs?: Record<string, unknown>
  text?: string
  content?: JSONNode[]
}

export interface ChecklistStats {
  done: number
  total: number
}

/** Counts checklist items (TipTap `taskItem` nodes, nested ones too) in a note's JSON. */
export function checklistStats(doc: JSONNode | null | undefined): ChecklistStats {
  const stats = { done: 0, total: 0 }
  const walk = (node: JSONNode) => {
    if (node.type === "taskItem") {
      stats.total += 1
      if (node.attrs?.checked === true) stats.done += 1
    }
    node.content?.forEach(walk)
  }
  if (doc) walk(doc)
  return stats
}

/** Parses the stored note value; old markdown notes (not JSON) have no checklist to count. */
export function parseNoteJSON(value: string | null | undefined): JSONNode | null {
  if (!value) return null
  try {
    const parsed = JSON.parse(value)
    return parsed?.type === "doc" ? parsed : null
  } catch {
    return null
  }
}

export function wordCount(text: string): number {
  const words = text.trim().match(/\S+/g)
  return words ? words.length : 0
}

/** Reading time in whole minutes at ~230 words a minute, never less than 1. */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / 230))
}

/** Ids of the cards a note links to ([[links]]), in order, without duplicates. */
export function linkedCardIds(doc: JSONNode | null | undefined): string[] {
  const ids: string[] = []
  const walk = (node: JSONNode) => {
    const id = node.attrs?.cardId
    if (node.type === "noteLink" && typeof id === "string" && !ids.includes(id)) ids.push(id)
    node.content?.forEach(walk)
  }
  if (doc) walk(doc)
  return ids
}
