import { describe, expect, it } from "vitest"
import { checklistStats, linkedCardIds, parseNoteJSON, readingMinutes, wordCount } from "./noteStats"

const task = (checked: boolean, nested: object[] = []) => ({
  type: "taskItem",
  attrs: { checked },
  content: [{ type: "paragraph", content: [{ type: "text", text: "x" }] }, ...nested],
})

describe("checklistStats", () => {
  it("counts done and total task items, including nested ones", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "paragraph" },
        {
          type: "taskList",
          content: [task(true), task(false, [{ type: "taskList", content: [task(true), task(false)] }])],
        },
      ],
    }
    expect(checklistStats(doc)).toEqual({ done: 2, total: 4 })
  })

  it("ignores bullet lists and handles empty notes", () => {
    const doc = { type: "doc", content: [{ type: "bulletList", content: [{ type: "listItem" }] }] }
    expect(checklistStats(doc)).toEqual({ done: 0, total: 0 })
    expect(checklistStats(null)).toEqual({ done: 0, total: 0 })
  })
})

describe("parseNoteJSON", () => {
  it("returns the doc for TipTap JSON and null for legacy markdown or junk", () => {
    expect(parseNoteJSON('{"type":"doc","content":[]}')).toEqual({ type: "doc", content: [] })
    expect(parseNoteJSON("# Old markdown note")).toBeNull()
    expect(parseNoteJSON('{"type":"other"}')).toBeNull()
    expect(parseNoteJSON("")).toBeNull()
  })
})

describe("wordCount and readingMinutes", () => {
  it("counts words separated by any whitespace", () => {
    expect(wordCount("  one two\nthree\tfour  ")).toBe(4)
    expect(wordCount("")).toBe(0)
  })

  it("rounds reading time and never says zero minutes", () => {
    expect(readingMinutes(0)).toBe(1)
    expect(readingMinutes(486)).toBe(2)
    expect(readingMinutes(1000)).toBe(4)
  })
})

describe("linkedCardIds", () => {
  it("collects link targets in order without duplicates", () => {
    const link = (id: string) => ({ type: "noteLink", attrs: { cardId: id, label: "x" } })
    const doc = { type: "doc", content: [{ type: "paragraph", content: [link("b"), link("a"), link("b")] }] }
    expect(linkedCardIds(doc)).toEqual(["b", "a"])
    expect(linkedCardIds(null)).toEqual([])
  })
})
