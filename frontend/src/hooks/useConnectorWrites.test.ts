import { describe, expect, it } from "vitest"
import { cardsWrittenSince } from "./useConnectorWrites"

const writes = [
  { card_id: "a", at: "2026-12-09T10:00:00.000000+00:00" },
  { card_id: "b", at: "2026-12-09T10:00:05.000000+00:00" },
  { card_id: "a", at: "2026-12-09T10:00:09.000000+00:00" },
]

describe("cardsWrittenSince", () => {
  it("gives the cards written after the last look, each once", () => {
    expect(cardsWrittenSince(writes, "2026-12-09T10:00:01.000000+00:00")).toEqual(["b", "a"])
    expect(cardsWrittenSince(writes, "2026-12-09T10:00:05.000000+00:00")).toEqual(["a"])
  })

  it("gives every card when nothing was written before", () => {
    expect(cardsWrittenSince(writes, null)).toEqual(["a", "b"])
  })
})
