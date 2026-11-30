import { describe, expect, it } from "vitest"
import { MATCH_LABELS, matchStrength } from "./matchStrength"

describe("matchStrength", () => {
  it("maps scores to bars at the bucket edges", () => {
    expect(matchStrength(0.95)).toBe(4)
    expect(matchStrength(0.8)).toBe(4)
    expect(matchStrength(0.7999)).toBe(3)
    expect(matchStrength(0.72)).toBe(3)
    expect(matchStrength(0.64)).toBe(2)
    expect(matchStrength(0.6399)).toBe(1)
  })

  it("never returns less than one bar", () => {
    expect(matchStrength(0)).toBe(1)
    expect(matchStrength(-1)).toBe(1)
  })

  it("has a label for every strength", () => {
    expect(MATCH_LABELS[matchStrength(0.9)]).toBe("Strong match")
    expect(MATCH_LABELS[matchStrength(0.5)]).toBe("Weak match")
  })
})
