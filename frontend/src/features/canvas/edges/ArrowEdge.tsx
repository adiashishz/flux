import { memo } from "react"
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from "@xyflow/react"
import { cn } from "@/lib/utils"
import { useCanvasUI } from "../canvasContext"
import { DEFAULT_STROKE, edgeColor, type CanvasEdge } from "../model"
import { EditableText } from "../nodes/EditableText"

/**
 * A curved arrow with an optional label on a chip of the canvas colour. Double-click to label it.
 * The arrowhead marker is defined inside the edge so exported images keep it.
 */
export const ArrowEdge = memo(function ArrowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<CanvasEdge>) {
  const ui = useCanvasUI()
  const editing = ui.editingId === id
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition })
  const color = edgeColor(data?.color)
  const markerId = `arrowhead-${id}`
  const label = data?.label ?? ""

  return (
    <>
      <defs>
        <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 10 5 0 10z" fill={color} />
        </marker>
      </defs>
      {selected && <path d={path} fill="none" stroke="var(--color-brand-soft)" strokeWidth={8} strokeLinecap="round" />}
      <BaseEdge
        id={id}
        path={path}
        markerEnd={`url(#${markerId})`}
        interactionWidth={18}
        style={{
          stroke: selected ? "var(--color-brand)" : color,
          strokeWidth: data?.strokeWidth ?? DEFAULT_STROKE + 0.1,
          strokeDasharray: data?.dashed ? "5 5" : undefined,
          strokeLinecap: "round",
        }}
      />
      {(label || editing) && (
        <EdgeLabelRenderer>
          <div
            className={cn(
              "nodrag nopan absolute rounded-sm bg-canvas px-1 text-[11.5px] leading-snug",
              editing ? "pointer-events-auto min-w-[80px]" : "pointer-events-auto cursor-default"
            )}
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              color: data?.color && data.color !== "ink" ? color : "var(--color-text-2)",
            }}
            onDoubleClick={() => ui.setEditingId(id)}
          >
            <EditableText
              value={label}
              editing={editing}
              enter="commit"
              placeholder="Label"
              onCommit={(value) => {
                ui.updateEdgeData(id, { label: value.trim() || undefined })
                ui.setEditingId(null)
              }}
              className="text-center whitespace-nowrap"
            />
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
})
