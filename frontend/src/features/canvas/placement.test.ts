import { describe, expect, it } from "vitest"
import { nodeFor, reparent } from "./placement"
import type { CanvasNode } from "./model"

const frame: CanvasNode = { id: "f", type: "frame", position: { x: 100, y: 100 }, width: 400, height: 300, data: {} }
const box = (id: string, x: number, y: number, parentId?: string): CanvasNode => ({
  id, type: "rect", position: { x, y }, width: 100, height: 50, ...(parentId ? { parentId } : {}), data: {},
})

describe("placing shapes", () => {
  it("a click places the default size centred on the pointer", () => {
    const node = nodeFor("rect", { kind: "click", at: { x: 100, y: 100 } })!
    expect(node).toMatchObject({ type: "rect", position: { x: 10, y: 68 }, width: 180, height: 64 })
  })

  it("a drag sets the size, never below the minimum", () => {
    const node = nodeFor("ellipse", { kind: "drag", rect: { x: 5, y: 6, width: 10, height: 200 } })!
    expect(node).toMatchObject({ position: { x: 5, y: 6 }, width: 40, height: 200 })
  })

  it("a stroke becomes a draw node whose points start at its corner", () => {
    const node = nodeFor("draw", { kind: "stroke", points: [[50, 60], [60, 80], [90, 70]] })!
    expect(node.position).toEqual({ x: 50, y: 60 })
    expect(node.data.box).toEqual([40, 20])
    expect(node.data.points?.[0]).toEqual([0, 0])
  })

  it("stickies grow with their text; frames sit underneath", () => {
    expect(nodeFor("sticky", { kind: "click", at: { x: 0, y: 0 } })).not.toHaveProperty("height")
    expect(nodeFor("frame", { kind: "click", at: { x: 0, y: 0 } })!.zIndex).toBe(-1)
  })
})

describe("frames", () => {
  it("a shape dropped over a frame moves into it, keeping its place on screen", () => {
    const [, moved] = reparent([frame, box("a", 150, 150)], new Set(["a"]))
    expect(moved).toMatchObject({ parentId: "f", position: { x: 50, y: 50 } })
  })

  it("a shape dragged out of its frame goes back to the canvas", () => {
    const nodes = reparent([frame, box("a", 600, 0, "f")], new Set(["a"]))
    expect(nodes[1].parentId).toBeUndefined()
    expect(nodes[1].position).toEqual({ x: 700, y: 100 })
  })

  it("the smallest frame under the shape wins", () => {
    const inner: CanvasNode = { ...frame, id: "g", position: { x: 120, y: 120 }, width: 200, height: 200 }
    const nodes = reparent([frame, inner, box("a", 150, 150)], new Set(["a"]))
    expect(nodes.find((n) => n.id === "a")!.parentId).toBe("g")
  })

  it("returns the same list when nothing changes", () => {
    const nodes = [frame, box("a", 0, 0)]
    expect(reparent(nodes, new Set(["a"]))).toBe(nodes)
  })
})
