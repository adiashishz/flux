import type { DashboardBoard, DashboardTotals, StatusCounts } from "@/types"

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

/** "12 boards across 3 workspaces and your personal space" */
export function boardsSubtitle(totals: DashboardTotals, hasPersonal: boolean): string {
  const boards = plural(totals.boards, "board", "boards")
  if (totals.workspaces === 0) return hasPersonal ? `${boards} in your personal space` : boards
  const workspaces = plural(totals.workspaces, "workspace", "workspaces")
  return `${boards} across ${workspaces}${hasPersonal ? " and your personal space" : ""}`
}

/** The board's workspace as the board dialogs want it, or null for a personal board. */
export function dashboardWorkspace(board: DashboardBoard) {
  return board.workspace_id && board.workspace_title
    ? { id: board.workspace_id, title: board.workspace_title, color: board.workspace_color ?? "blue" }
    : null
}
