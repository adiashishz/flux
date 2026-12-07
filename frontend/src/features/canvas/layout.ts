import { graphlib, layout } from "@dagrejs/dagre"
import type { AiDiagram, CanvasColor } from "@/types"
import { DEFAULT_SIZE, newId, type CanvasEdge, type CanvasNode } from "./model"

const FRAME_PADDING = 40
const NODE_GAP = 48
const RANK_GAP = 96
/** Room between existing content and an inserted diagram. */
export const INSERT_GAP = 120

/** A fresh object every time: dagre writes x and y onto the size it's given. */
function nodeSize(shape: AiDiagram["nodes"][number]["shape"], hasSublabel: boolean) {
  const { width, height } = DEFAULT_SIZE[shape]
  return { width, height: shape === "rect" && !hasSublabel ? 48 : height }
}

/** Filled backgrounds for the main path, success and failure; outlines for the rest, as in the design. */
const FILLED: CanvasColor[] = ["indigo", "green", "red"]

/**
 * Lays out an AI diagram left to right inside a new frame whose top left corner is `origin`.
 * Returns the frame first, then its shapes (positioned relative to the frame), and the arrows.
 */
export function layoutDiagram(diagram: AiDiagram, origin: { x: number; y: number }) {
  const graph = new graphlib.Graph()
  graph.setGraph({ rankdir: "LR", nodesep: NODE_GAP, ranksep: RANK_GAP, marginx: 0, marginy: 0 })
  graph.setDefaultEdgeLabel(() => ({}))

  for (const node of diagram.nodes) {
    graph.setNode(node.id, nodeSize(node.shape, !!node.sublabel))
  }
  for (const edge of diagram.edges) {
    // Labels need room between ranks.
    graph.setEdge(edge.source, edge.target, edge.label ? { width: Math.min(160, edge.label.length * 7 + 12), height: 18 } : {})
  }
  layout(graph)

  /** Sides that face each other: back edges and vertical steps don't all leave right and arrive left. */
  function sides(source: string, target: string) {
    const a = graph.node(source)
    const b = graph.node(target)
    const dx = b.x - a.x
    const dy = b.y - a.y
    if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? (["right", "left"] as const) : (["left", "right"] as const)
    return dy >= 0 ? (["bottom", "top"] as const) : (["top", "bottom"] as const)
  }

  const frameId = newId("f")
  const ids = new Map(diagram.nodes.map((n) => [n.id, newId()]))
  let width = 0
  let height = 0

  const children: CanvasNode[] = diagram.nodes.map((node) => {
    const placed = graph.node(node.id)
    const size = nodeSize(node.shape, !!node.sublabel)
    const x = placed.x - size.width / 2 + FRAME_PADDING
    const y = placed.y - size.height / 2 + FRAME_PADDING
    width = Math.max(width, x + size.width)
    height = Math.max(height, y + size.height)
    return {
      id: ids.get(node.id)!,
      type: node.shape,
      parentId: frameId,
      position: { x, y },
      width: size.width,
      height: size.height,
      data: {
        label: node.label,
        ...(node.sublabel ? { sublabel: node.sublabel } : {}),
        color: node.color,
        fill: FILLED.includes(node.color),
        ...(node.color === "violet" ? { dashed: true } : {}),
      },
    }
  })

  const frame: CanvasNode = {
    id: frameId,
    type: "frame",
    position: origin,
    width: width + FRAME_PADDING,
    height: height + FRAME_PADDING,
    zIndex: -1,
    data: { label: diagram.title },
  }

  const edges: CanvasEdge[] = diagram.edges
    .filter((e) => ids.has(e.source) && ids.has(e.target))
    .map((edge) => {
      const [sourceHandle, targetHandle] = sides(edge.source, edge.target)
      return {
        id: newId("e"),
        type: "arrow" as const,
        source: ids.get(edge.source)!,
        target: ids.get(edge.target)!,
        sourceHandle,
        targetHandle,
        data: {
          ...(edge.label ? { label: edge.label } : {}),
          ...(edge.dashed ? { dashed: true, color: "violet" as const } : {}),
        },
      }
    })

  return { frameId, nodes: [frame, ...children], edges }
}
