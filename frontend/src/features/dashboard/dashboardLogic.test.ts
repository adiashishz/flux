import { describe, expect, it } from "vitest"
import {
  boardDueChip, boardTabs, filterBoards, greeting, groupThisWeek, percent, sortBoards, summarySentence,
  ALL_TAB, PERSONAL_TAB,
} from "./dashboardLogic"
import type { DashboardBoard, DashboardSummary, HomeCard } from "@/types"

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
})

// Monday, November 30 2026
const today = new Date(2026, 10, 30, 9, 0)

const card = (title: string, due_date: string | null): HomeCard => ({
  id: title, kind: "note", title, due_date, pinned: false, checklist_done: 0, checklist_total: 0, updated_at: "",
  column_id: "c", column_title: "To do", board_id: "b", board_title: "Board", workspace_id: null,
})

describe("groupThisWeek", () => {
  it("puts overdue first, then today, tomorrow and weekdays in date order", () => {
    const groups = groupThisWeek(
      [card("Thu", "2026-12-03"), card("Late", "2026-11-27"), card("Now", "2026-11-30"),
       card("Tue", "2026-12-01"), card("Later late", "2026-11-20"), card("Now 2", "2026-11-30")],
      today
    )
    expect(groups.map((g) => g.label)).toEqual(["Overdue", "Today", "Tomorrow", "Thursday"])
    expect(groups[0].cards.map((c) => c.title)).toEqual(["Late", "Later late"])
    expect(groups[1].cards.map((c) => c.title)).toEqual(["Now", "Now 2"])
    expect(groups[1]).toMatchObject({ tone: "today", date: "Nov 30" })
    expect(groups[3].date).toBe("Dec 3")
  })

  it("skips cards without a date and returns nothing for an empty week", () => {
    expect(groupThisWeek([card("x", null)], today)).toEqual([])
  })
})

const summary = (change: Partial<DashboardSummary> = {}): DashboardSummary => ({
  open_cards: 14, active_boards: 6, due_today: 2, overdue: 1, quiet: 2, ...change,
})
const text = (s: DashboardSummary) => summarySentence(s).map((p) => p.text).join("")

describe("summarySentence", () => {
  it("joins every part with an Oxford comma", () => {
    expect(text(summary())).toBe(
      "You have 14 open cards, 1 overdue, 2 due today, and 2 that haven't moved in over two weeks."
    )
  })

  it("drops parts that are zero and uses singular forms", () => {
    expect(text(summary({ open_cards: 1, active_boards: 1, due_today: 0, overdue: 0, quiet: 1 }))).toBe(
      "You have 1 open card and 1 that hasn't moved in over two weeks."
    )
    expect(text(summary({ due_today: 0, overdue: 0, quiet: 0 }))).toBe("You have 14 open cards.")
  })

  it("has a calm empty state", () => {
    expect(text(summary({ open_cards: 0 }))).toBe("Nothing open — enjoy the quiet.")
  })

  it("marks overdue and quiet parts as warnings", () => {
    const parts = summarySentence(summary())
    expect(parts.find((p) => p.text === "1 overdue")?.emphasis).toBe("warning")
  })
})

describe("greeting", () => {
  it("follows the local hour", () => {
    expect(greeting(new Date(2026, 0, 1, 8))).toBe("Good morning")
    expect(greeting(new Date(2026, 0, 1, 13))).toBe("Good afternoon")
    expect(greeting(new Date(2026, 0, 1, 20))).toBe("Good evening")
  })
})
