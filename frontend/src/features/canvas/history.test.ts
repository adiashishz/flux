import { describe, expect, it } from "vitest"
import { HISTORY_LIMIT, canRedo, canUndo, commit, createHistory, redo, undo } from "./history"

const same = (a: number, b: number) => a === b

describe("canvas history", () => {
  it("undoes and redoes one step at a time", () => {
    let h = createHistory(0)
    h = commit(h, 1, same)
    h = commit(h, 2, same)
    expect(h.present).toBe(2)
    h = undo(h)
    expect(h.present).toBe(1)
    h = undo(h)
    expect(h.present).toBe(0)
    expect(canUndo(h)).toBe(false)
    h = redo(h)
    expect(h.present).toBe(1)
    expect(canRedo(h)).toBe(true)
  })

  it("a new step after undo drops the redo branch", () => {
    let h = commit(commit(createHistory(0), 1, same), 2, same)
    h = commit(undo(h), 5, same)
    expect(h.present).toBe(5)
    expect(canRedo(h)).toBe(false)
    expect(undo(h).present).toBe(1)
  })

  it("ignores a snapshot equal to the present", () => {
    const h = commit(createHistory(1), 1, same)
    expect(canUndo(h)).toBe(false)
  })

  it("keeps at most HISTORY_LIMIT steps", () => {
    let h = createHistory(0)
    for (let i = 1; i <= HISTORY_LIMIT + 20; i++) h = commit(h, i, same)
    expect(h.past).toHaveLength(HISTORY_LIMIT)
    expect(h.past[0]).toBe(20)
  })

  it("undo and redo at the ends change nothing", () => {
    const h = createHistory(3)
    expect(undo(h)).toBe(h)
    expect(redo(h)).toBe(h)
  })
})
