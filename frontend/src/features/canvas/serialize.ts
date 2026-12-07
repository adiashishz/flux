import type { CanvasDoc } from "@/types"
import type { CanvasEdge, CanvasNode } from "./model"

export const EMPTY_DOC: CanvasDoc = { version: 1, nodes: [], edges: [] }

const round = (n: number) => Math.round(n * 100) / 100

/** Frames sit under everything else, and a parent must come before its children in React Flow's list. */
export function orderNodes<T extends { id: string; type?: string; parentId?: string }>(nodes: T[]): T[] {
  const frames = nodes.filter((n) => n.type === "frame")
  const rest = nodes.filter((n) => n.type !== "frame")
  return [...frames, ...rest]
}

/** The saved document as React Flow nodes and edges. Anything unreadable is skipped, not fatal. */
export function toFlow(doc: CanvasDoc | null | undefined): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  const source = doc && Array.isArray(doc.nodes) && Array.isArray(doc.edges) ? doc : EMPTY_DOC
  const ids = new Set<string>()
  const nodes: CanvasNode[] = []
  for (const n of source.nodes) {
    if (!n || typeof n.id !== "string" || !n.position || ids.has(n.id)) continue
    ids.add(n.id)
    nodes.push({
      id: n.id,
      type: n.type,
      position: { x: Number(n.position.x) || 0, y: Number(n.position.y) || 0 },
      ...(n.width ? { width: n.width } : {}),
      ...(n.height ? { height: n.height } : {}),
      ...(n.parentId ? { parentId: n.parentId } : {}),
      ...(n.type === "frame" ? { zIndex: -1 } : {}),
      data: n.data ?? {},
    })
  }
  // A child whose frame is gone keeps its place relative to the canvas instead.
  for (const node of nodes) {
    if (node.parentId && !ids.has(node.parentId)) delete node.parentId
  }
  const edges: CanvasEdge[] = source.edges
    .filter((e) => e && typeof e.id === "string" && ids.has(e.source) && ids.has(e.target))
    .map((e) => ({
      id: e.id,
      type: "arrow" as const,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? null,
      targetHandle: e.targetHandle ?? null,
      data: e.data ?? {},
    }))
  return { nodes: orderNodes(nodes), edges }
}

/** React Flow state as the document the server stores: no selection, measurements or drag state. */
export function toDoc(
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  viewport?: { x: number; y: number; zoom: number }
): CanvasDoc {
  return {
    version: 1,
    nodes: orderNodes(nodes).map((n) => ({
      id: n.id,
      type: n.type,
      position: { x: round(n.position.x), y: round(n.position.y) },
      ...(n.width ? { width: round(n.width) } : {}),
      ...(n.height ? { height: round(n.height) } : {}),
      ...(n.parentId ? { parentId: n.parentId } : {}),
      data: n.data,
    })),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      ...(e.sourceHandle ? { sourceHandle: e.sourceHandle } : {}),
      ...(e.targetHandle ? { targetHandle: e.targetHandle } : {}),
      data: e.data ?? {},
    })),
    ...(viewport ? { viewport: { x: round(viewport.x), y: round(viewport.y), zoom: round(viewport.zoom) } } : {}),
  }
}

/** Every card the canvas links to (card nodes and shapes linked to a card), for live titles. */
export function linkedCardIds(nodes: CanvasNode[]): string[] {
  const ids: string[] = []
  for (const node of nodes) {
    const id = node.data.cardId
    if (typeof id === "string" && !ids.includes(id)) ids.push(id)
  }
  return ids
}
