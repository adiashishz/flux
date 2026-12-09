import { addDays, parseISODate, toISODate } from "@/utils/dueDate"
import type { DashboardBoard, DashboardSummary, HomeCard, StatusCounts } from "@/types"

export const PERSONAL_TAB = "personal"
export const ALL_TAB = "all"

export type SortKey = "edited" | "name"

export interface BoardTab {
  key: string
  label: string
  count: number
}

/** All, Personal, then one tab per workspace that has boards (first-seen order). */
export function boardTabs(boards: DashboardBoard[]): BoardTab[] {
  const workspaces = new Map<string, BoardTab>()
  let personal = 0
  for (const board of boards) {
    if (!board.workspace_id) {
      personal += 1
      continue
    }
    const tab = workspaces.get(board.workspace_id)
    if (tab) tab.count += 1
    else workspaces.set(board.workspace_id, { key: board.workspace_id, label: board.workspace_title ?? "Workspace", count: 1 })
  }
  return [
    { key: ALL_TAB, label: "All", count: boards.length },
    ...(personal ? [{ key: PERSONAL_TAB, label: "Personal", count: personal }] : []),
    ...[...workspaces.values()].sort((a, b) => a.label.localeCompare(b.label)),
  ]
}

export function filterBoards(boards: DashboardBoard[], tab: string): DashboardBoard[] {
  if (tab === ALL_TAB) return boards
  if (tab === PERSONAL_TAB) return boards.filter((b) => !b.workspace_id)
  return boards.filter((b) => b.workspace_id === tab)
}

/** Last edited: newest activity first, boards with no cards last. Name: A–Z. */
export function sortBoards(boards: DashboardBoard[], sort: SortKey): DashboardBoard[] {
  const copy = [...boards]
  if (sort === "name") return copy.sort((a, b) => a.title.localeCompare(b.title))
  return copy.sort((a, b) => {
    if (a.last_activity_at === b.last_activity_at) return a.title.localeCompare(b.title)
    if (!a.last_activity_at) return 1
    if (!b.last_activity_at) return -1
    return b.last_activity_at.localeCompare(a.last_activity_at)
  })
}

/** Whole percent, "0%" for nothing. */
export function percent(part: number, total: number): string {
  return total > 0 ? `${Math.round((100 * part) / total)}%` : "0%"
}

export function boardStatusCounts(board: DashboardBoard): StatusCounts {
  return {
    todo: board.todo_count,
    in_progress: board.in_progress_count,
    review: board.review_count,
    done: board.done_count,
  }
}

/** The board card's chip: overdue wins over due this week; nothing when neither. */
export function boardDueChip(board: DashboardBoard): { label: string; tone: "overdue" | "week" } | null {
  if (board.overdue_count > 0) return { label: `${board.overdue_count} overdue`, tone: "overdue" }
  if (board.due_week_count > 0) return { label: `${board.due_week_count} due this week`, tone: "week" }
  return null
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** The board's workspace as the board dialogs want it, or null for a personal board. */
export function dashboardWorkspace(board: DashboardBoard) {
  return board.workspace_id && board.workspace_title
    ? { id: board.workspace_id, title: board.workspace_title, color: board.workspace_color ?? "blue" }
    : null
}

export interface DayGroup {
  key: string
  label: string
  /** Short date under the label ("Nov 26"); empty for the Overdue group. */
  date: string
  tone: "overdue" | "today" | "normal"
  cards: HomeCard[]
}

/** Cards due this week, grouped: Overdue first, then Today, Tomorrow and each weekday in order. */
export function groupThisWeek(cards: HomeCard[], today: Date): DayGroup[] {
  const todayKey = toISODate(today)
  const tomorrowKey = toISODate(addDays(today, 1))
  const overdue: HomeCard[] = []
  const byDay = new Map<string, HomeCard[]>()

  for (const card of cards) {
    if (!card.due_date) continue
    if (card.due_date < todayKey) overdue.push(card)
    else byDay.set(card.due_date, [...(byDay.get(card.due_date) ?? []), card])
  }

  const groups: DayGroup[] = []
  if (overdue.length) groups.push({ key: "overdue", label: "Overdue", date: "", tone: "overdue", cards: overdue })
  for (const key of [...byDay.keys()].sort()) {
    const day = parseISODate(key)!
    const label = key === todayKey ? "Today" : key === tomorrowKey ? "Tomorrow" : day.toLocaleDateString("en-US", { weekday: "long" })
    groups.push({
      key,
      label,
      date: day.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      tone: key === todayKey ? "today" : "normal",
      cards: byDay.get(key)!,
    })
  }
  return groups
}

export interface SummaryPart {
  text: string
  emphasis?: "strong" | "warning"
}

/** "You have 14 open cards, 1 overdue, 2 due today, and 2 that haven't moved in over two weeks." */
export function summarySentence(summary: DashboardSummary): SummaryPart[] {
  if (summary.open_cards === 0) return [{ text: "Nothing open — enjoy the quiet." }]

  const parts: SummaryPart[][] = []
  parts.push([{ text: "You have " }, { text: plural(summary.open_cards, "open card", "open cards"), emphasis: "strong" }])
  if (summary.overdue > 0) parts.push([{ text: `${summary.overdue} overdue`, emphasis: "warning" }])
  if (summary.due_today > 0) parts.push([{ text: `${summary.due_today} due today`, emphasis: "strong" }])
  if (summary.quiet > 0) {
    parts.push([
      { text: plural(summary.quiet, "that hasn't moved", "that haven't moved"), emphasis: "warning" },
      { text: " in over two weeks" },
    ])
  }

  const out: SummaryPart[] = []
  parts.forEach((part, i) => {
    if (i > 0) out.push({ text: i === parts.length - 1 ? (parts.length > 2 ? ", and " : " and ") : ", " })
    out.push(...part)
  })
  out.push({ text: "." })
  return out
}

/** "Good morning" / "Good afternoon" / "Good evening" for the local hour. */
export function greeting(now: Date): string {
  const hour = now.getHours()
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}
