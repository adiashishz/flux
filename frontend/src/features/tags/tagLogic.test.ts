import { describe, expect, it } from "vitest"
import { filterCardsByTags, matchTags } from "./tagLogic"
import type { Tag } from "@/types"

const research: Tag = { id: "r", name: "Research", color: "blue" }
const copy: Tag = { id: "c", name: "Copy", color: "green" }
const cards = [{ id: 1, tags: [research] }, { id: 2, tags: [copy, research] }, { id: 3, tags: [] }]

describe("filterCardsByTags", () => {
  it("keeps cards with any chosen tag", () => {
    expect(filterCardsByTags(cards, ["c"]).map((c) => c.id)).toEqual([2])
    expect(filterCardsByTags(cards, ["c", "r"]).map((c) => c.id)).toEqual([1, 2])
  })

  it("keeps everything when nothing is chosen", () => {
    expect(filterCardsByTags(cards, [])).toHaveLength(3)
  })
})

describe("matchTags", () => {
  it("matches part of a name, ignoring case", () => {
    expect(matchTags([research, copy], "SEAR")).toEqual({ matches: [research], canCreate: true })
  })

  it("offers create only when no tag has exactly that name", () => {
    expect(matchTags([research, copy], " copy ").canCreate).toBe(false)
    expect(matchTags([research, copy], "")).toEqual({ matches: [research, copy], canCreate: false })
  })
})
