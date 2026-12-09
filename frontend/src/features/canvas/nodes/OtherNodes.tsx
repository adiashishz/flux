import { memo } from "react"
import { cardPlace } from "@/utils/cardPlace"
import { NodeResizer, type NodeProps } from "@xyflow/react"
import { ArrowUpRight, FileText } from "lucide-react"
import { cn } from "@/lib/utils"
import { CanvasTile } from "@/components/common/CanvasTile"
import { useCanvasUI } from "../canvasContext"
import { DEFAULT_STROKE, MIN_SIZE, colorVars, type CanvasNode } from "../model"
import { EditableText } from "./EditableText"
import { NodeHandles } from "./NodeHandles"
import { strokePath } from "./strokePath"

const STICKY_SIZE = { s: "text-[12.5px]", m: "text-[13.5px]", l: "text-[16px]" } as const
const TEXT_SIZE = { s: "text-[13px]", m: "text-[16px]", l: "text-[22px]" } as const

function Resizer({ selected, editing, keepAspectRatio }: { selected: boolean; editing?: boolean; keepAspectRatio?: boolean }) {
  return (
    <NodeResizer
      isVisible={selected && !editing}
      minWidth={MIN_SIZE.width}
      minHeight={MIN_SIZE.height}
      keepAspectRatio={keepAspectRatio}
      handleClassName="canvas-resize-handle"
      lineClassName="canvas-resize-line"
    />
  )
}

/** Yellow note, tilted a little. */
export const StickyNode = memo(function StickyNode({ id, data, selected }: NodeProps<CanvasNode>) {
  const ui = useCanvasUI()
  const editing = ui.editingId === id
  return (
    <>
      <Resizer selected={selected} editing={editing} />
      <NodeHandles />
      <div
        onDoubleClick={() => ui.setEditingId(id)}
        className={cn(
          "size-full min-h-[96px] -rotate-2 rounded-[4px_4px_4px_16px] bg-sticky px-4 py-3.5 leading-[1.45] text-sticky-ink shadow-[0_6px_16px_var(--color-sticky-shadow)]",
          selected && "canvas-selected"
        )}
      >
        <EditableText
          value={data.label ?? ""}
          editing={editing}
          onCommit={(label) => {
            ui.updateNodeData(id, { label })
            ui.setEditingId(null)
          }}
          placeholder="Write something…"
          className={STICKY_SIZE[data.fontSize ?? "m"]}
        />
      </div>
    </>
  )
})

/** Free text: an annotation in italics, sized to its words. */
export const TextNode = memo(function TextNode({ id, data, selected }: NodeProps<CanvasNode>) {
  const ui = useCanvasUI()
  const editing = ui.editingId === id
  return (
    <div
      onDoubleClick={() => ui.setEditingId(id)}
      className={cn("min-w-[24px] rounded-sm px-0.5 leading-[1.4] italic", editing ? "w-[260px]" : "whitespace-pre", selected && "canvas-selected")}
      style={{ color: data.color && data.color !== "ink" ? colorVars(data.color).stroke : "var(--color-text-2)" }}
    >
      <EditableText
        value={data.label ?? ""}
        editing={editing}
        onCommit={(label) => {
          // An empty text box is removed rather than left invisible.
          if (!label.trim()) ui.removeNode(id)
          else ui.updateNodeData(id, { label })
          ui.setEditingId(null)
        }}
        placeholder="Text"
        className={cn("whitespace-pre", TEXT_SIZE[data.fontSize ?? "s"])}
      />
    </div>
  )
})

/**
 * A titled area that groups what is dropped in it. Only its title and resize handles take the pointer
 * (index.css), so dragging inside a frame still selects and pans like the empty canvas.
 */
export const FrameNode = memo(function FrameNode({ id, data, selected }: NodeProps<CanvasNode>) {
  const ui = useCanvasUI()
  const editing = ui.editingId === id
  return (
    <>
      <Resizer selected={selected} editing={editing} />
      <div
        className={cn(
          "canvas-frame-title absolute -top-[22px] left-0 max-w-full cursor-grab truncate text-[12.5px] font-semibold text-text-2",
          selected && "text-brand-ink"
        )}
        onDoubleClick={() => ui.setEditingId(id)}
      >
        <EditableText
          value={data.label ?? ""}
          editing={editing}
          enter="commit"
          onCommit={(label) => {
            ui.updateNodeData(id, { label: label.trim() || "Frame" })
            ui.setEditingId(null)
          }}
          className="min-w-[120px] whitespace-nowrap"
        />
      </div>
      <div
        className={cn(
          "size-full rounded-[14px] border bg-frame",
          selected ? "border-brand" : "border-frame-border"
        )}
      />
    </>
  )
})

/** A freehand stroke. Points live in the box it was drawn in, so resizing scales the drawing. */
export const DrawNode = memo(function DrawNode({ data, selected }: NodeProps<CanvasNode>) {
  const [w, h] = data.box ?? [1, 1]
  return (
    <>
      <Resizer selected={selected} />
      <svg
        aria-hidden="true"
        className={cn("size-full overflow-visible", selected && "canvas-selected rounded-sm")}
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
      >
        <path
          d={strokePath(data.points ?? [])}
          fill="none"
          stroke={colorVars(data.color).stroke}
          strokeWidth={(data.strokeWidth ?? DEFAULT_STROKE) + 0.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </>
  )
})

/** Another card on the canvas, with its live title. Double-click or ↗ opens it. */
export const CardNode = memo(function CardNode({ data, selected }: NodeProps<CanvasNode>) {
  const ui = useCanvasUI()
  const card = data.cardId ? ui.linkedCards?.get(data.cardId) : undefined
  const missing = ui.linkedCards !== undefined && !card
  const open = () => card && ui.openCard(card)
  return (
    <>
      <NodeHandles />
      <div
        onDoubleClick={open}
        className={cn(
          "flex size-full min-h-[56px] items-center gap-2.5 rounded-xl border bg-surface px-3 py-2 shadow-[0_1px_2px_rgba(28,28,26,0.05)]",
          selected ? "canvas-selected border-border-strong" : "border-border"
        )}
      >
        {card?.kind === "canvas" ? (
          <CanvasTile size={26} />
        ) : (
          <span aria-hidden="true" className="grid size-[26px] shrink-0 place-items-center rounded-md bg-hover text-text-2">
            <FileText size={14} />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={cn("truncate text-[13.5px] font-semibold text-text", missing && "text-text-3 line-through")}>
            {card?.title ?? (missing ? "Deleted card" : "Loading…")}
          </span>
          {card && <span className="truncate text-[12px] text-text-3">{cardPlace(card)}</span>}
        </span>
        {card && (
          <button
            type="button"
            aria-label={`Open “${card.title}”`}
            title="Open card"
            onClick={(e) => {
              e.stopPropagation()
              open()
            }}
            className="nodrag grid size-6 shrink-0 place-items-center rounded-md text-text-3 hover:bg-hover hover:text-text"
          >
            <ArrowUpRight size={14} />
          </button>
        )}
      </div>
    </>
  )
})
