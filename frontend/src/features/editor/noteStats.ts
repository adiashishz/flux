interface JSONNode {
  type?: string
  attrs?: Record<string, unknown>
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
