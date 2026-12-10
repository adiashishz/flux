import { describe, expect, it } from "vitest"
import { formatSeconds, spacedDictation } from "./useDictation"

describe("formatSeconds", () => {
  it("shows minutes and two-digit seconds", () => {
    expect(formatSeconds(0)).toBe("0:00")
    expect(formatSeconds(9)).toBe("0:09")
    expect(formatSeconds(75)).toBe("1:15")
    expect(formatSeconds(295)).toBe("4:55")
  })
})

describe("spacedDictation", () => {
  it("adds a space after a word", () => {
    expect(spacedDictation("d", "Ship it.")).toBe(" Ship it.")
    expect(spacedDictation(".", "Ship it.")).toBe(" Ship it.")
  })

  it("adds nothing at the start of a line or after a space", () => {
    expect(spacedDictation("", "Ship it.")).toBe("Ship it.")
    expect(spacedDictation(" ", "Ship it.")).toBe("Ship it.")
  })

  it("keeps the space or punctuation live dictation's later parts start with", () => {
    expect(spacedDictation("e", " board")).toBe(" board")
    expect(spacedDictation("a", ". Then ship")).toBe(". Then ship")
    expect(spacedDictation("a", ", add")).toBe(", add")
  })

  it("doesn't double a space", () => {
    expect(spacedDictation(" ", " board")).toBe("board")
    expect(spacedDictation("", " board")).toBe("board")
  })
})
