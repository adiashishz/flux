import { useReactFlow, useViewport } from "@xyflow/react"
import { Redo2, Undo2 } from "lucide-react"
import { MOD_KEY } from "@/utils/platform"

const panel =
  "flex items-center rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(28,28,26,0.05)]"
const button =
  "grid h-[34px] min-w-[34px] place-items-center rounded-[9px] text-text-2 transition-colors hover:bg-hover hover:text-text disabled:text-text-4 disabled:hover:bg-transparent"

/** Bottom left: zoom out / level / in, then undo and redo. Clicking the level goes back to 100%. */
export function ZoomControls({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: {
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
}) {
  const { zoomIn, zoomOut, zoomTo } = useReactFlow()
  const { zoom } = useViewport()
  return (
    <div className="absolute bottom-4 left-4 z-10 flex gap-2">
      <div className={panel}>
        <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => zoomOut({ duration: 150 })} className={`${button} text-base`}>
          −
        </button>
        <button
          type="button"
          title="Reset to 100%"
          onClick={() => zoomTo(1, { duration: 150 })}
          className={`${button} px-1.5 text-[12.5px] font-medium tabular-nums`}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => zoomIn({ duration: 150 })} className={`${button} text-base`}>
          +
        </button>
      </div>
      <div className={panel}>
        <button type="button" aria-label="Undo" title={`Undo (${MOD_KEY}Z)`} disabled={!canUndo} onClick={onUndo} className={button}>
          <Undo2 size={15} />
        </button>
        <button type="button" aria-label="Redo" title={`Redo (${MOD_KEY}⇧Z)`} disabled={!canRedo} onClick={onRedo} className={button}>
          <Redo2 size={15} />
        </button>
      </div>
    </div>
  )
}
