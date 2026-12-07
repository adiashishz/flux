import { useReactFlow, useViewport, type Rect } from "@xyflow/react"
import { Link2, PaintBucket, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import type { CanvasColor, CanvasNodeData } from "@/types"
import { COLORS, DEFAULT_STROKE, STROKE_WIDTHS, colorVars, isShape, type CanvasEdge, type CanvasNode } from "../model"

export type StylePatch = Pick<CanvasNodeData, "color" | "fill" | "dashed" | "strokeWidth" | "fontSize">

const BAR_HEIGHT = 40
const GAP = 12
/** Keep clear of the tool bar at the top. */
const TOP_LIMIT = 72
const SIZES = ["s", "m", "l"] as const

const iconButton =
  "grid size-7 place-items-center rounded-[7px] text-text-2 transition-colors hover:bg-hover hover:text-text aria-pressed:bg-hover aria-pressed:text-text [&_svg]:size-[15px]"

/** Colours, fill, dashes, stroke width, text size, link and delete for whatever is selected. */
export function StyleBar({
  nodes,
  edges,
  onStyle,
  onLinkCard,
  onDelete,
}: {
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  onStyle: (patch: StylePatch) => void
  onLinkCard: (() => void) | null
  onDelete: () => void
}) {
  const { getNodesBounds, getInternalNode } = useReactFlow<CanvasNode, CanvasEdge>()
  const viewport = useViewport()

  const bounds = selectionBounds()
  if (!bounds) return null

  const first = nodes[0]?.data ?? edges[0]?.data ?? {}
  const color: CanvasColor = first.color ?? "ink"
  const shapes = nodes.filter((n) => isShape(n.type))
  const stroked = nodes.filter((n) => isShape(n.type) || n.type === "draw").length > 0 || edges.length > 0
  const texted = nodes.some((n) => isShape(n.type) || n.type === "text" || n.type === "sticky")
  const colored = nodes.some((n) => n.type !== "frame" && n.type !== "card" && n.type !== "sticky") || edges.length > 0
  const strokeWidth = (first.strokeWidth as number | undefined) ?? DEFAULT_STROKE
  const fontSize = (first.fontSize as (typeof SIZES)[number] | undefined) ?? (nodes[0]?.type === "text" ? "s" : "m")
  const dashed = !!first.dashed
  const filled = shapes.length > 0 && shapes.every((n) => n.data.fill)

  const left = (bounds.x + bounds.width / 2) * viewport.zoom + viewport.x
  const above = bounds.y * viewport.zoom + viewport.y - GAP - BAR_HEIGHT
  const top = above >= TOP_LIMIT ? above : (bounds.y + bounds.height) * viewport.zoom + viewport.y + GAP

  function selectionBounds(): Rect | null {
    if (nodes.length > 0) return getNodesBounds(nodes)
    if (edges.length === 0) return null
    const ends = edges.flatMap((e) => [getInternalNode(e.source), getInternalNode(e.target)]).filter((n) => !!n)
    if (ends.length === 0) return null
    const centers = ends.map((n) => ({
      x: n.internals.positionAbsolute.x + (n.measured.width ?? 0) / 2,
      y: n.internals.positionAbsolute.y + (n.measured.height ?? 0) / 2,
    }))
    const xs = centers.map((c) => c.x)
    const ys = centers.map((c) => c.y)
    return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) }
  }

  return (
    <div
      role="toolbar"
      aria-label="Shape style"
      className="nodrag nopan absolute z-10 flex -translate-x-1/2 items-center gap-1 rounded-[10px] border border-border bg-surface px-1.5 py-[5px] shadow-[0_8px_24px_rgba(28,28,26,0.1)]"
      style={{ left, top }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {colored && (
        <>
          {COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-label={c.label}
              aria-pressed={c.value === color}
              title={c.label}
              onClick={() => onStyle({ color: c.value })}
              className={cn(
                "mx-px size-6 rounded-full transition-shadow",
                c.value === color
                  ? "shadow-[0_0_0_2px_var(--color-surface),0_0_0_3.5px_var(--color-shape-ink)]"
                  : "shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]"
              )}
              style={{ background: colorVars(c.value).stroke }}
            />
          ))}
          <span aria-hidden="true" className="mx-1 h-[18px] w-px bg-border" />
        </>
      )}
      {shapes.length > 0 && (
        <button type="button" aria-label="Fill" title="Fill" aria-pressed={filled} onClick={() => onStyle({ fill: !filled })} className={iconButton}>
          <PaintBucket />
        </button>
      )}
      {stroked && (
        <>
          <button
            type="button"
            aria-label="Dashed"
            title="Dashed"
            aria-pressed={dashed}
            onClick={() => onStyle({ dashed: !dashed })}
            className={iconButton}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
              <path d="M4 12h3M10.5 12h3M17 12h3" />
            </svg>
          </button>
          <button
            type="button"
            aria-label={`Stroke width: ${strokeWidth}`}
            title="Stroke width"
            onClick={() => onStyle({ strokeWidth: next(STROKE_WIDTHS, strokeWidth) })}
            className={iconButton}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
              <path d="M4 6h16" strokeWidth={1.2} opacity={strokeWidth === 1.5 ? 1 : 0.45} />
              <path d="M4 12h16" strokeWidth={2.2} opacity={strokeWidth === 2.5 ? 1 : 0.45} />
              <path d="M4 18h16" strokeWidth={3.4} opacity={strokeWidth === 4 ? 1 : 0.45} />
            </svg>
          </button>
        </>
      )}
      {texted && (
        <button
          type="button"
          aria-label={`Text size: ${fontSize.toUpperCase()}`}
          title="Text size"
          onClick={() => onStyle({ fontSize: next(SIZES, fontSize) })}
          className={cn(iconButton, "w-auto px-1.5 text-[13px] font-semibold")}
        >
          Aa<span className="ml-0.5 text-[10px] font-medium text-text-3">{fontSize.toUpperCase()}</span>
        </button>
      )}
      {onLinkCard && (
        <button type="button" aria-label="Link to a card" title="Link to a card" onClick={onLinkCard} className={iconButton}>
          <Link2 />
        </button>
      )}
      <button type="button" aria-label="Delete" title="Delete (⌫)" onClick={onDelete} className={cn(iconButton, "text-text-3")}>
        <Trash2 />
      </button>
    </div>
  )
}

function next<T>(values: readonly T[], current: T): T {
  const at = values.indexOf(current)
  return values[(at + 1) % values.length]
}
