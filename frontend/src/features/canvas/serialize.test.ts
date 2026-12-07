import { describe, expect, it } from "vitest"
import type { CanvasDoc } from "@/types"
import { linkedCardIds, toDoc, toFlow } from "./serialize"
import type { CanvasNode } from "./model"

const doc: CanvasDoc = {
  version: 1,
  nodes: [
    { id: "a", type: "rect", position: { x: 10, y: 20 }, width: 180, height: 64, parentId: "f", data: { label: "API" } },
    { id: "f", type: "frame", position: { x: 0, y: 0 }, width: 400, height: 300, data: { label: "Flow" } },
    { id: "c", type: "card", position: { x: 500, y: 0 }, data: { cardId: "card-1" } },
  ],
  edges: [
    { id: "e1", source: "a", target: "c", sourceHandle: "right", targetHandle: "left", data: { label: "calls" } },
    { id: "e2", source: "a", target: "gone", data: {} },
  ],
  viewport: { x: 0, y: 0, zoom: 1 },
}

describe("canvas serialisation", () => {
  it("puts frames before their children and drops arrows to missing shapes", () => {
    const { nodes, edges } = toFlow(doc)
    expect(nodes.map((n) => n.id)).toEqual(["f", "a", "c"])
    expect(nodes[0].zIndex).toBe(-1)
    expect(edges.map((e) => e.id)).toEqual(["e1"])
    expect(edges[0].type).toBe("arrow")
  })

  it("round-trips without React Flow's runtime fields", () => {
    const { nodes, edges } = toFlow(doc)
    const live: CanvasNode[] = nodes.map((n) => ({ ...n, selected: true, dragging: false, measured: { width: 1, height: 1 } }))
    const saved = toDoc(live, edges, { x: 1.234, y: 2, zoom: 0.5 })
    expect(saved.nodes[1]).toEqual(doc.nodes[0])
    expect(saved.nodes[0]).not.toHaveProperty("zIndex")
    expect(saved.nodes[0]).not.toHaveProperty("selected")
    expect(saved.edges).toEqual([doc.edges[0]])
    expect(saved.viewport).toEqual({ x: 1.23, y: 2, zoom: 0.5 })
  })

  it("a child whose frame is missing stays on the canvas", () => {
    const { nodes } = toFlow({ ...doc, nodes: [doc.nodes[0]] })
    expect(nodes[0].parentId).toBeUndefined()
  })

  it("survives an empty or broken document", () => {
    expect(toFlow(null)).toEqual({ nodes: [], edges: [] })
    expect(toFlow({ version: 1 } as CanvasDoc)).toEqual({ nodes: [], edges: [] })
  })

  it("lists linked cards once", () => {
    const { nodes } = toFlow({
      ...doc,
      nodes: [...doc.nodes, { id: "s", type: "rect", position: { x: 0, y: 0 }, data: { cardId: "card-2" } }, { id: "c2", type: "card", position: { x: 0, y: 0 }, data: { cardId: "card-1" } }],
    })
    expect(linkedCardIds(nodes)).toEqual(["card-1", "card-2"])
  })
})
