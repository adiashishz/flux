import { describe, expect, it } from "vitest"
import { buildLinkItems } from "./linkItems"

const result = (id: string, title: string) => ({
  id, kind: "note" as const, title, content_preview: "", column_id: "c", column_title: "To do", board_id: "b", board_title: "Launch", workspace_id: null,
})

describe("buildLinkItems", () => {
  it("lists matches except the note itself, then offers a new card", () => {
    const items = buildLinkItems([result("self", "Landing"), result("a", "Landing page hero")], " land ", "self", "In progress")
    expect(items.map((i) => i.label)).toEqual(["Landing page hero", "New card “land”"])
    expect(items[0]).toMatchObject({ kind: "card", cardId: "a", detail: "Launch · To do" })
    expect(items[1]).toMatchObject({ kind: "create", title: "land", detail: "in In progress" })
  })

  it("offers nothing to create for an empty query and caps matches at six", () => {
    const many = Array.from({ length: 9 }, (_, i) => result(`id${i}`, `Card ${i}`))
    const items = buildLinkItems(many, "", "self", "To do")
    expect(items).toHaveLength(6)
    expect(items.every((i) => i.kind === "card")).toBe(true)
  })

  it("offers a new standalone note from a standalone note", () => {
    const items = buildLinkItems([], "ideas", "self", null)
    expect(items).toEqual([expect.objectContaining({ kind: "create", label: "New note “ideas”", detail: "in Notes" })])
  })

  it("labels standalone notes in results", () => {
    const note = { ...result("n", "Reading list"), column_id: null, column_title: null, board_id: null, board_title: null }
    expect(buildLinkItems([note], "", "self", "To do")[0].detail).toBe("Note")
  })
})
