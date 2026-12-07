import { useRef, useState } from "react"
import { useReactFlow } from "@xyflow/react"
import { cn } from "@/lib/utils"
import type { PlacingTool } from "../model"

export type Placement =
  | { kind: "click"; at: { x: number; y: number } }
  | { kind: "drag"; rect: { x: number; y: number; width: number; height: number } }
  | { kind: "stroke"; points: [number, number][] }

/** Below this many screen pixels a press counts as a click (default size), not a drag. */
const DRAG_THRESHOLD = 4

/**
 * Sits over the canvas while a placing tool is active. Click places the default size, drag sets the
 * size, and the Draw tool records a stroke. Everything it reports is in canvas (flow) coordinates.
 */
export function CreationOverlay({
  tool,
  onPlace,
}: {
  tool: PlacingTool
  onPlace: (placement: Placement, event: { shiftKey: boolean }) => void
}) {
  const { screenToFlowPosition } = useReactFlow()
  const box = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const stroke = useRef<[number, number][]>([])
  // Preview in overlay pixels.
  const [preview, setPreview] = useState<{ x: number; y: number; width: number; height: number } | null>(null)
  const [trail, setTrail] = useState<string>("")

  function local(e: React.PointerEvent) {
    const rect = box.current!.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = { x: e.clientX, y: e.clientY }
    if (tool === "draw") {
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY })
      stroke.current = [[p.x, p.y]]
      const l = local(e)
      setTrail(`M${l.x} ${l.y}`)
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!start.current) return
    if (tool === "draw") {
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY })
      stroke.current.push([p.x, p.y])
      const l = local(e)
      setTrail((t) => `${t}L${l.x} ${l.y}`)
      return
    }
    const rect = box.current!.getBoundingClientRect()
    const x0 = start.current.x - rect.left
    const y0 = start.current.y - rect.top
    const { x, y } = local(e)
    setPreview({ x: Math.min(x0, x), y: Math.min(y0, y), width: Math.abs(x - x0), height: Math.abs(y - y0) })
  }

  function onPointerUp(e: React.PointerEvent) {
    const from = start.current
    start.current = null
    setPreview(null)
    setTrail("")
    if (!from) return
    if (tool === "draw") {
      if (stroke.current.length > 0) onPlace({ kind: "stroke", points: stroke.current }, e)
      stroke.current = []
      return
    }
    const moved = Math.hypot(e.clientX - from.x, e.clientY - from.y) > DRAG_THRESHOLD
    // Text sizes itself, so a drag just picks where it starts.
    if (!moved || tool === "text") {
      onPlace({ kind: "click", at: screenToFlowPosition({ x: from.x, y: from.y }) }, e)
      return
    }
    const a = screenToFlowPosition({ x: from.x, y: from.y })
    const b = screenToFlowPosition({ x: e.clientX, y: e.clientY })
    onPlace(
      {
        kind: "drag",
        rect: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) },
      },
      e
    )
  }

  return (
    <div
      ref={box}
      aria-hidden="true"
      className={cn("absolute inset-0 z-[5] touch-none", tool === "text" ? "cursor-text" : "cursor-crosshair")}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        start.current = null
        stroke.current = []
        setPreview(null)
        setTrail("")
      }}
    >
      {preview && (
        <div
          className={cn(
            "absolute border-[1.5px] border-brand bg-brand/5",
            tool === "ellipse" ? "rounded-[50%]" : tool === "frame" ? "rounded-[14px]" : "rounded-xl"
          )}
          style={{ left: preview.x, top: preview.y, width: preview.width, height: preview.height }}
        />
      )}
      {trail && (
        <svg className="absolute inset-0 size-full overflow-visible">
          <path d={trail} fill="none" stroke="var(--color-shape-ink)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  )
}
