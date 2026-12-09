import { describe, expect, it } from "vitest"
import { boardsSubtitle, homeSubtitle } from "./homeLogic"

describe("boardsSubtitle", () => {
  it("counts boards and workspaces", () => {
    const totals = { boards: 12, workspaces: 3 }
    expect(boardsSubtitle(totals, true)).toBe("12 boards across 3 workspaces and your personal space")
    expect(boardsSubtitle({ ...totals, workspaces: 1 }, false)).toBe("12 boards across 1 workspace")
    expect(boardsSubtitle({ ...totals, boards: 1, workspaces: 0 }, true)).toBe("1 board in your personal space")
  })
})

describe("homeSubtitle", () => {
  it("counts workspaces once and adds notes when there are some", () => {
    const boards = [{ workspace_id: "a" }, { workspace_id: "a" }, { workspace_id: "b" }, { workspace_id: null }]
    expect(homeSubtitle(boards, 0)).toBe("4 boards across 2 workspaces and your personal space")
    expect(homeSubtitle(boards, 1)).toBe("4 boards across 2 workspaces and your personal space · 1 note")
    expect(homeSubtitle([], 3)).toBe("0 boards · 3 notes")
  })
})
