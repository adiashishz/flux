import { Handle, Position } from "@xyflow/react"

const SIDES = [
  { id: "top", position: Position.Top },
  { id: "right", position: Position.Right },
  { id: "bottom", position: Position.Bottom },
  { id: "left", position: Position.Left },
] as const

/**
 * One connection point per side. They are all "source" handles: the canvas uses loose connections, so an
 * arrow can join any two sides. Hidden until you hover a shape or pick the Arrow tool (see index.css).
 */
export function NodeHandles() {
  return (
    <>
      {SIDES.map((side) => (
        <Handle key={side.id} id={side.id} type="source" position={side.position} className="canvas-handle" />
      ))}
    </>
  )
}
