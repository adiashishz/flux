import type { MenuItem } from "./components/SuggestionMenu"

export type SlashAction =
  | "text" | "h1" | "h2" | "h3" | "bullet" | "ordered" | "checklist" | "quote" | "code" | "divider"
  | "link" | "due" | "dictate"

export interface SlashItem extends MenuItem {
  action: SlashAction
  keywords: string[]
}

const BASIC = "Basic blocks"
const INSERT = "Insert"

/** Everything the / menu offers, in display order. `detail` is the markdown shortcut that does the same. */
export const SLASH_ITEMS: SlashItem[] = [
  { key: "text", action: "text", label: "Text", detail: "", group: BASIC, keywords: ["paragraph", "plain"] },
  { key: "h1", action: "h1", label: "Heading 1", detail: "#", group: BASIC, keywords: ["title", "h1"] },
  { key: "h2", action: "h2", label: "Heading 2", detail: "##", group: BASIC, keywords: ["subtitle", "h2"] },
  { key: "h3", action: "h3", label: "Heading 3", detail: "###", group: BASIC, keywords: ["h3"] },
  { key: "bullet", action: "bullet", label: "Bulleted list", detail: "-", group: BASIC, keywords: ["ul", "bullets"] },
  { key: "ordered", action: "ordered", label: "Numbered list", detail: "1.", group: BASIC, keywords: ["ol", "ordered"] },
  { key: "checklist", action: "checklist", label: "Checklist", detail: "[]", group: BASIC, keywords: ["todo", "task", "checkbox"] },
  { key: "quote", action: "quote", label: "Quote", detail: ">", group: BASIC, keywords: ["blockquote", "citation"] },
  { key: "code", action: "code", label: "Code block", detail: "```", group: BASIC, keywords: ["snippet", "pre"] },
  { key: "divider", action: "divider", label: "Divider", detail: "---", group: BASIC, keywords: ["hr", "line", "rule"] },
  { key: "link", action: "link", label: "Link to note", detail: "[[", group: INSERT, keywords: ["note", "card", "reference"] },
  { key: "due", action: "due", label: "Due date", detail: "", group: INSERT, keywords: ["date", "deadline", "calendar"] },
  { key: "dictate", action: "dictate", label: "Dictate", detail: "", group: INSERT, keywords: ["voice", "speech", "microphone", "talk"] },
]

/** Items whose label or keywords start with (or contain) the typed text; label prefix matches first. */
export function filterSlashItems(query: string, items: SlashItem[] = SLASH_ITEMS): SlashItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return items
  const score = (item: SlashItem) => {
    const label = item.label.toLowerCase()
    if (label.startsWith(q)) return 0
    if (item.keywords.some((k) => k.startsWith(q))) return 1
    if (label.includes(q)) return 2
    return -1
  }
  return items
    .map((item, index) => ({ item, index, s: score(item) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.index - b.index)
    .map((x) => x.item)
}
