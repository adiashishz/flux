import { memo } from "react"
import { NodeResizer, type NodeProps } from "@xyflow/react"
import { Link2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { useCanvasUI } from "../canvasContext"
import { DEFAULT_STROKE, MIN_SIZE, colorVars, type CanvasNode } from "../model"
import { EditableText } from "./EditableText"
import { NodeHandles } from "./NodeHandles"

const LABEL_SIZE = { s: "text-[12.5px]", m: "text-[14px]", l: "text-[18px]" } as const

/** Rectangle, ellipse, diamond and database: an outlined shape with a label and an optional sublabel. */
export const ShapeNode = memo(function ShapeNode({ id, type, data, selected }: NodeProps<CanvasNode>) {
  const ui = useCanvasUI()
  const editing = ui.editingId === id
  const colors = colorVars(data.color)
  const strokeWidth = data.strokeWidth ?? DEFAULT_STROKE
  const background = data.fill ? colors.fill : "var(--color-surface)"
  const centered = type === "ellipse" || type === "diamond"
  const text = data.sublabel ? `${data.label ?? ""}\n${data.sublabel}` : (data.label ?? "")

  function commit(value: string) {
    const [label, ...rest] = value.split("\n")
    ui.updateNodeData(id, { label: label.trim(), sublabel: rest.join(" ").trim() || undefined })
    ui.setEditingId(null)
  }

  return (
    <>
      <NodeResizer
        isVisible={selected && !editing}
        minWidth={MIN_SIZE.width}
        minHeight={MIN_SIZE.height}
        handleClassName="canvas-resize-handle"
        lineClassName="canvas-resize-line"
      />
      <NodeHandles />
      <div
        onDoubleClick={() => ui.setEditingId(id)}
        className={cn(
          "canvas-shape relative flex size-full flex-col justify-center gap-0.5 text-text",
          centered ? "items-center px-4 text-center" : "px-3.5 py-2",
          selected && "canvas-selected"
        )}
        style={
          type === "diamond"
            ? undefined
            : {
                background,
                border: `${strokeWidth}px ${data.dashed ? "dashed" : "solid"} ${colors.stroke}`,
                borderRadius: type === "ellipse" ? "50%" : type === "database" ? "12px 12px 28px 28px" : 12,
              }
        }
      >
        {type === "diamond" && (
          <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
            <polygon
              points="50,1 99,50 50,99 1,50"
              fill={background}
              stroke={colors.stroke}
              strokeWidth={strokeWidth}
              strokeDasharray={data.dashed ? "5 5" : undefined}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
        <EditableText
          value={text}
          editing={editing}
          onCommit={commit}
          enter="commit"
          placeholder="Label"
          className={cn("relative w-full leading-[1.3] font-semibold", LABEL_SIZE[data.fontSize ?? "m"], centered && "text-center")}
        >
          {data.label ? (
            <>
              <span className="block">{data.label}</span>
              {data.sublabel && (
                <span className="mt-0.5 block text-[12px] leading-[1.35] font-normal" style={{ color: data.color && data.color !== "ink" ? colors.ink : "var(--color-text-2)" }}>
                  {data.sublabel}
                </span>
              )}
            </>
          ) : (
            ""
          )}
        </EditableText>
      </div>
      {data.cardId && <LinkedCardChip cardId={data.cardId} />}
    </>
  )
})

/** Under a shape linked to a card: the card's live title; click to open it. */
function LinkedCardChip({ cardId }: { cardId: string }) {
  const ui = useCanvasUI()
  const card = ui.linkedCards?.get(cardId)
  const missing = ui.linkedCards !== undefined && !card
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        if (card) ui.openCard(card)
      }}
      disabled={!card}
      title={card ? `Open “${card.title}”` : missing ? "This card was deleted" : undefined}
      className="nodrag absolute top-[calc(100%+6px)] left-0 inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11.5px] text-text-2 shadow-[0_1px_2px_rgba(28,28,26,0.05)] hover:text-text disabled:opacity-60"
    >
      <Link2 size={11} aria-hidden="true" className="shrink-0" />
      <span className={cn("truncate", missing && "line-through")}>{card?.title ?? (missing ? "Deleted card" : "…")}</span>
    </button>
  )
}
