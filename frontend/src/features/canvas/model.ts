import type { Edge, Node } from "@xyflow/react"
import type { CanvasColor, CanvasEdgeData, CanvasNodeData, CanvasNodeType } from "@/types"

/** React Flow's view of a canvas: the saved node and edge, plus runtime fields (selected, measured…). */
export type CanvasNode = Node<CanvasNodeData, CanvasNodeType>
export type CanvasEdge = Edge<CanvasEdgeData, "arrow">

export type Tool =
  | "select"
  | "hand"
  | "rect"
  | "ellipse"
  | "diamond"
  | "arrow"
  | "draw"
  | "text"
  | "sticky"
  | "frame"
  | "card"

/** Tools that place something by clicking or dragging on the canvas. */
export const PLACING_TOOLS = ["rect", "ellipse", "diamond", "draw", "text", "sticky", "frame"] as const
export type PlacingTool = (typeof PLACING_TOOLS)[number]

export function isPlacingTool(tool: Tool): tool is PlacingTool {
  return (PLACING_TOOLS as readonly string[]).includes(tool)
}

export const SHAPES = ["rect", "ellipse", "diamond", "database"] as const
export type ShapeType = (typeof SHAPES)[number]

export function isShape(type: string | undefined): type is ShapeType {
  return (SHAPES as readonly string[]).includes(type ?? "")
}

export const COLORS: { value: CanvasColor; label: string }[] = [
  { value: "ink", label: "Ink" },
  { value: "indigo", label: "Indigo" },
  { value: "green", label: "Green" },
  { value: "red", label: "Red" },
  { value: "violet", label: "Violet" },
]

export const STROKE_WIDTHS = [1.5, 2.5, 4] as const
export const DEFAULT_STROKE = 1.5

/** Size of a node placed with a click (a drag sets its own size). Text sizes itself. */
export const DEFAULT_SIZE: Record<Exclude<PlacingTool, "draw" | "text"> | "database" | "card", { width: number; height: number }> = {
  rect: { width: 180, height: 64 },
  ellipse: { width: 160, height: 72 },
  diamond: { width: 150, height: 100 },
  database: { width: 180, height: 70 },
  sticky: { width: 190, height: 120 },
  frame: { width: 480, height: 320 },
  card: { width: 240, height: 64 },
}

export const MIN_SIZE = { width: 40, height: 28 }

/** CSS variables for a colour (see the canvas tokens in index.css). */
export function colorVars(color: CanvasColor = "ink") {
  return {
    stroke: `var(--color-shape-${color})`,
    fill: `var(--color-shape-${color}-fill)`,
    ink: `var(--color-shape-${color}-ink)`,
  }
}

/** Arrows in the default colour are drawn a little softer than shape outlines, as in the design. */
export function edgeColor(color: CanvasColor = "ink") {
  return color === "ink" ? "var(--color-edge)" : `var(--color-shape-${color})`
}

let counter = 0
/** Ids only need to be unique within one canvas. */
export function newId(prefix = "n") {
  counter = (counter + 1) % 1_000_000
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}
