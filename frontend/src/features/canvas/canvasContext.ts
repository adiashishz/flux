import { createContext, useContext } from "react"
import type { CanvasEdgeData, CanvasNodeData, CardRef } from "@/types"
import type { Tool } from "./model"

/**
 * What custom nodes and edges need from the whiteboard. React Flow renders them itself, so they get it
 * from context rather than props; the data still comes from CanvasPage (the data owner).
 */
export interface CanvasUI {
  tool: Tool
  /** The node or edge whose text is being edited. */
  editingId: string | null
  setEditingId: (id: string | null) => void
  /** Saves a finished edit as one undo step. */
  updateNodeData: (id: string, patch: Partial<CanvasNodeData>) => void
  updateEdgeData: (id: string, patch: Partial<CanvasEdgeData>) => void
  removeNode: (id: string) => void
  /** Live titles of linked cards; undefined while loading. */
  linkedCards: Map<string, CardRef> | undefined
  openCard: (card: CardRef) => void
}

export const CanvasContext = createContext<CanvasUI | null>(null)

export function useCanvasUI() {
  const ui = useContext(CanvasContext)
  if (!ui) throw new Error("useCanvasUI must be used inside the whiteboard")
  return ui
}
