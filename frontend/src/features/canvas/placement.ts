import type { CanvasNode, PlacingTool } from "./model"
import { DEFAULT_SIZE, MIN_SIZE, newId } from "./model"
import { orderNodes } from "./serialize"
import { simplify } from "./nodes/strokePath"
import type { Placement } from "./components/CreationOverlay"

/** A new node for what was placed with a tool, in canvas coordinates. */
export function nodeFor(tool: PlacingTool, placement: Placement): CanvasNode | null {
  const id = newId()
  if (tool === "draw") {
    if (placement.kind !== "stroke") return null
    const points = simplify(placement.points)
    const xs = points.map((p) => p[0])
    const ys = points.map((p) => p[1])
    const minX = Math.min(...xs)
    const minY = Math.min(...ys)
    const width = Math.max(Math.max(...xs) - minX, 1)
    const height = Math.max(Math.max(...ys) - minY, 1)
    return {
      id,
      type: "draw",
      position: { x: minX, y: minY },
      width,
      height,
      data: { points: points.map(([x, y]) => [round(x - minX), round(y - minY)]), box: [width, height] },
    }
  }
  if (tool === "text") {
    const at = placement.kind === "click" ? placement.at : placement.kind === "drag" ? placement.rect : null
    if (!at) return null
    return { id, type: "text", position: { x: at.x, y: at.y - 10 }, data: { label: "" } }
  }
  const size = DEFAULT_SIZE[tool]
  const rect =
    placement.kind === "drag"
      ? {
          x: placement.rect.x,
          y: placement.rect.y,
          width: Math.max(placement.rect.width, MIN_SIZE.width),
          height: Math.max(placement.rect.height, MIN_SIZE.height),
        }
      : placement.kind === "click"
        ? { x: placement.at.x - size.width / 2, y: placement.at.y - size.height / 2, ...size }
        : null
  if (!rect) return null
  return {
    id,
    type: tool,
    position: { x: rect.x, y: rect.y },
    width: rect.width,
    ...(tool === "sticky" ? {} : { height: rect.height }),
    ...(tool === "frame" ? { zIndex: -1 } : {}),
    data: tool === "frame" ? { label: "Frame" } : tool === "sticky" ? { label: "" } : { color: "ink" },
  }
}

const round = (n: number) => Math.round(n * 10) / 10

/** Drops keys set to undefined, so the saved document stays small. */
export function clean<T extends Record<string, unknown>>(data: T): T {
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) as T
}

function size(node: CanvasNode) {
  return { width: node.width ?? node.measured?.width ?? 0, height: node.height ?? node.measured?.height ?? 0 }
}

/**
 * Puts each of `ids` in the smallest frame that holds its centre, or takes it out of its frame when it's
 * no longer over one. Frames themselves stay at the top level, so a child's canvas position is simply
 * its frame's position plus its own.
 */
export function reparent(nodes: CanvasNode[], ids: Set<string>): CanvasNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const frames = nodes.filter((n) => n.type === "frame")
  const absolute = (n: CanvasNode) => {
    const parent = n.parentId ? byId.get(n.parentId) : undefined
    return parent ? { x: parent.position.x + n.position.x, y: parent.position.y + n.position.y } : n.position
  }
  let changed = false
  const next = nodes.map((node) => {
    if (!ids.has(node.id) || node.type === "frame") return node
    const abs = absolute(node)
    const { width, height } = size(node)
    const cx = abs.x + width / 2
    const cy = abs.y + height / 2
    let best: CanvasNode | undefined
    for (const frame of frames) {
      const f = size(frame)
      const inside = cx >= frame.position.x && cx <= frame.position.x + f.width && cy >= frame.position.y && cy <= frame.position.y + f.height
      if (inside && (!best || f.width * f.height < size(best).width * size(best).height)) best = frame
    }
    if ((best?.id ?? undefined) === node.parentId) return node
    changed = true
    const { parentId: _old, ...rest } = node
    return best
      ? { ...rest, parentId: best.id, position: { x: abs.x - best.position.x, y: abs.y - best.position.y } }
      : { ...rest, position: abs }
  })
  return changed ? orderNodes(next) : nodes
}
