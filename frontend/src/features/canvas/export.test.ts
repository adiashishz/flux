import { describe, expect, it } from "vitest"
import { exportFileName, exportFrame } from "./export"

describe("export", () => {
  it("names the file after the card", () => {
    expect(exportFileName("System architecture v2", "png")).toBe("system-architecture-v2.png")
    expect(exportFileName("  Ünïcode / stuff!! ", "svg")).toBe("unicode-stuff.svg")
    expect(exportFileName("???", "png")).toBe("canvas.png")
  })

  it("frames the drawing with padding", () => {
    expect(exportFrame({ x: -10, y: 20, width: 100, height: 50 })).toEqual({
      width: 196,
      height: 146,
      transform: "translate(58px, 28px) scale(1)",
    })
  })

  it("shrinks very large drawings", () => {
    const frame = exportFrame({ x: 0, y: 0, width: 11904, height: 100 })
    expect(frame.width).toBe(6000)
    expect(frame.transform).toContain("scale(0.5)")
  })
})
