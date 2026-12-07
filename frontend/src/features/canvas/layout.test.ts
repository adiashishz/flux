import { describe, expect, it } from "vitest"
import type { AiDiagram } from "@/types"
import { layoutDiagram } from "./layout"
import { DEFAULT_SIZE } from "./model"

const diagram: AiDiagram = {
  title: "Request flow",
  nodes: [
    { id: "client", label: "Client", sublabel: "", shape: "ellipse", color: "ink" },
    { id: "api", label: "API", sublabel: "Django", shape: "rect", color: "indigo" },
    { id: "db", label: "Postgres", sublabel: "", shape: "database", color: "violet" },
  ],
  edges: [
    { source: "client", target: "api", label: "HTTPS", dashed: false },
    { source: "api", target: "db", label: "", dashed: true },
  ],
}

describe("AI diagram layout", () => {
  const { frameId, nodes, edges } = layoutDiagram(diagram, { x: 100, y: 50 })
  const [frame, ...shapes] = nodes

  it("wraps the shapes in a titled frame at the origin", () => {
    expect(frame).toMatchObject({ id: frameId, type: "frame", position: { x: 100, y: 50 }, data: { label: "Request flow" } })
    expect(shapes.every((n) => n.parentId === frameId)).toBe(true)
  })

  it("lays out left to right inside the frame", () => {
    const x = (label: string) => shapes.find((n) => n.data.label === label)!.position.x
    expect(x("Client")).toBeLessThan(x("API"))
    expect(x("API")).toBeLessThan(x("Postgres"))
    for (const shape of shapes) {
      expect(shape.position.x).toBeGreaterThanOrEqual(0)
      expect(shape.position.y).toBeGreaterThanOrEqual(0)
      expect(shape.position.x + shape.width!).toBeLessThanOrEqual(frame.width!)
      expect(shape.position.y + shape.height!).toBeLessThanOrEqual(frame.height!)
    }
  })

  it("never stacks shapes of the same kind on one spot", () => {
    const rects: AiDiagram = {
      title: "Many boxes",
      nodes: ["a", "b", "c", "d"].map((id) => ({ id, label: id, sublabel: "detail", shape: "rect" as const, color: "ink" as const })),
      edges: [
        { source: "a", target: "b", label: "", dashed: false },
        { source: "b", target: "c", label: "", dashed: false },
        { source: "b", target: "d", label: "", dashed: false },
        { source: "d", target: "b", label: "retry", dashed: false },
      ],
    }
    const placed = layoutDiagram(rects, { x: 0, y: 0 }).nodes.slice(1).map((n) => `${n.position.x},${n.position.y}`)
    expect(new Set(placed).size).toBe(4)
    expect(DEFAULT_SIZE.rect).toEqual({ width: 180, height: 64 })
  })

  it("keeps the model's styling and gives every shape a fresh id", () => {
    const api = shapes.find((n) => n.data.label === "API")!
    expect(api).toMatchObject({ type: "rect", data: { sublabel: "Django", color: "indigo", fill: true } })
    expect(shapes.find((n) => n.data.label === "Postgres")!.data).toMatchObject({ fill: false, dashed: true })
    expect(shapes.map((n) => n.id)).not.toContain("api")
  })

  it("arrows leave and arrive on the sides that face each other", () => {
    const back = layoutDiagram({ ...diagram, edges: [...diagram.edges, { source: "db", target: "client", label: "", dashed: false }] }, { x: 0, y: 0 })
    expect(back.edges[0]).toMatchObject({ sourceHandle: "right", targetHandle: "left" })
    expect(back.edges[2].sourceHandle).not.toBe("right")
  })

  it("connects the new ids, keeping labels and dashes", () => {
    const ids = new Set(shapes.map((n) => n.id))
    expect(edges.every((e) => ids.has(e.source) && ids.has(e.target))).toBe(true)
    expect(edges[0].data).toEqual({ label: "HTTPS" })
    expect(edges[1].data).toMatchObject({ dashed: true, color: "violet" })
  })
})
