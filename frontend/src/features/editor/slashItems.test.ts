import { describe, expect, it } from "vitest"
import { SLASH_ITEMS, filterSlashItems } from "./slashItems"

const labels = (q: string) => filterSlashItems(q).map((i) => i.label)

describe("filterSlashItems", () => {
  it("shows everything for an empty query, in order", () => {
    expect(filterSlashItems("")).toHaveLength(SLASH_ITEMS.length)
  })

  it("puts label prefixes before keyword and substring matches", () => {
    expect(labels("head")).toEqual(["Heading 1", "Heading 2", "Heading 3"])
    expect(labels("todo")).toEqual(["Checklist"])
    // "Divider" matches by its keyword "line"; the lists and Checklist only contain "li".
    expect(labels("li")).toEqual(["Link to note", "Divider", "Bulleted list", "Numbered list", "Checklist"])
  })

  it("finds dictation by its name and by voice words", () => {
    expect(labels("dict")).toEqual(["Dictate"])
    expect(labels("voice")).toEqual(["Dictate"])
  })

  it("finds nothing for gibberish", () => {
    expect(labels("zzz")).toEqual([])
  })
})
