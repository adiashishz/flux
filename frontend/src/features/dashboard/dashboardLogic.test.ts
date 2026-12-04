import { describe, expect, it } from "vitest"
import {
  boardDueChip, boardTabs, boardsSubtitle, filterBoards, percent, sortBoards, ALL_TAB, PERSONAL_TAB,
} from "./dashboardLogic"
import type { DashboardBoard, DashboardTotals } from "@/types"

const board = (title: string, change: Partial<DashboardBoard> = {}): DashboardBoard => ({
  id: title, title, description: "", workspace_id: null, workspace_title: null, position: 0,
  created_at: "", updated_at: "", column_count: 0, card_count: 0, done_count: 0, last_activity_at: null,
  pinned: false, workspace_color: null, todo_count: 0, in_progress_count: 0, review_count: 0, due_week_count: 0, overdue_count: 0, ...change,
})

const studio = { workspace_id: "s", workspace_title: "Studio" }
const research = { workspace_id: "r", workspace_title: "Research" }
const boards = [
  board("Launch", { ...studio, last_activity_at: "2026-11-30T10:00:00Z" }),
  board("Notes", { last_activity_at: "2026-11-29T10:00:00Z" }),
  board("Empty", { ...research }),
  board("Brand", { ...studio, last_activity_at: "2026-11-30T12:00:00Z" }),
]

describe("tabs and filters", () => {
  it("lists All, Personal and workspaces with counts", () => {
    expect(boardTabs(boards).map((t) => `${t.label} ${t.count}`)).toEqual(["All 4", "Personal 1", "Research 1", "Studio 2"])
  })

  it("filters by tab", () => {
    expect(filterBoards(boards, ALL_TAB)).toHaveLength(4)
    expect(filterBoards(boards, PERSONAL_TAB).map((b) => b.title)).toEqual(["Notes"])
    expect(filterBoards(boards, "s").map((b) => b.title)).toEqual(["Launch", "Brand"])
  })

  it("omits Personal when there are no personal boards", () => {
    expect(boardTabs([boards[0]]).map((t) => t.label)).toEqual(["All", "Studio"])
  })
})

describe("sortBoards", () => {
  it("puts the most recently edited first and boards without cards last", () => {
    expect(sortBoards(boards, "edited").map((b) => b.title)).toEqual(["Brand", "Launch", "Notes", "Empty"])
  })

  it("sorts by name", () => {
    expect(sortBoards(boards, "name").map((b) => b.title)).toEqual(["Brand", "Empty", "Launch", "Notes"])
  })
})

describe("numbers and labels", () => {
  it("rounds percentages and handles zero", () => {
    expect(percent(1, 3)).toBe("33%")
    expect(percent(2, 3)).toBe("67%")
    expect(percent(0, 0)).toBe("0%")
  })

  it("prefers overdue over due this week", () => {
    expect(boardDueChip(board("a", { overdue_count: 1, due_week_count: 3 }))).toEqual({ label: "1 overdue", tone: "overdue" })
    expect(boardDueChip(board("a", { due_week_count: 2 }))).toEqual({ label: "2 due this week", tone: "week" })
    expect(boardDueChip(board("a"))).toBeNull()
  })

  it("writes the subtitle", () => {
    const totals = { boards: 12, workspaces: 3 } as DashboardTotals
    expect(boardsSubtitle(totals, true)).toBe("12 boards across 3 workspaces and your personal space")
    expect(boardsSubtitle({ ...totals, workspaces: 1 }, false)).toBe("12 boards across 1 workspace")
    expect(boardsSubtitle({ ...totals, boards: 1, workspaces: 0 }, true)).toBe("1 board in your personal space")
  })
})
