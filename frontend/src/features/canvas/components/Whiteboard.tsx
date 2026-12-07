import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react"
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  MiniMap,
  ReactFlow,
  SelectionMode,
  useReactFlow,
  type Connection,
  type EdgeChangeset,
  type NodeChangeset,
  type Viewport,
} from "@xyflow/react"
import { cn } from "@/lib/utils"
import type { AiDiagram, CanvasDoc, CanvasEdgeData, CanvasNodeData, CardRef } from "@/types"
import { CanvasContext, type CanvasUI } from "../canvasContext"
import { canRedo, canUndo, commit, createHistory, redo, undo, type History } from "../history"
import { INSERT_GAP, layoutDiagram } from "../layout"
import {
  DEFAULT_SIZE,
  colorVars,
  isPlacingTool,
  isShape,
  newId,
  type CanvasEdge,
  type CanvasNode,
  type PlacingTool,
  type Tool,
} from "../model"
import { linkedCardIds, orderNodes, toDoc, toFlow } from "../serialize"
import { clean, nodeFor, reparent } from "../placement"
import { exportCanvas, type ExportFormat } from "../export"
import { ShapeNode } from "../nodes/ShapeNode"
import { CardNode, DrawNode, FrameNode, StickyNode, TextNode } from "../nodes/OtherNodes"
import { ArrowEdge } from "../edges/ArrowEdge"
import { useCanvasShortcuts } from "../useCanvasShortcuts"
import { CreationOverlay, type Placement } from "./CreationOverlay"
import { StyleBar, type StylePatch } from "./StyleBar"
import { ToolBar } from "./ToolBar"
import { ZoomControls } from "./ZoomControls"

const nodeTypes = {
  rect: ShapeNode,
  ellipse: ShapeNode,
  diamond: ShapeNode,
  database: ShapeNode,
  sticky: StickyNode,
  text: TextNode,
  frame: FrameNode,
  draw: DrawNode,
  card: CardNode,
}
const edgeTypes = { arrow: ArrowEdge }

type Snapshot = Pick<CanvasDoc, "nodes" | "edges">
const snapshotOf = (nodes: CanvasNode[], edges: CanvasEdge[]): Snapshot => {
  const { nodes: n, edges: e } = toDoc(nodes, edges)
  return { nodes: n, edges: e }
}
const sameSnapshot = (a: Snapshot, b: Snapshot) => JSON.stringify(a) === JSON.stringify(b)

/** What the page can ask of the whiteboard (it lives outside React Flow's state). */
export interface WhiteboardHandle {
  insertDiagram: (diagram: AiDiagram) => void
  /** Places a linked card at the centre of the view (the Link a card tool). */
  insertCard: (card: CardRef) => void
  /** Links the selected shape to a card (the style bar's link button). */
  linkSelection: (card: CardRef) => void
  /** The drawing as it would be saved now. */
  currentDoc: () => CanvasDoc
  /** Downloads the whole drawing; false when there is nothing to export. */
  exportImage: (format: ExportFormat, title: string) => Promise<boolean>
}

interface WhiteboardProps {
  initial: CanvasDoc | null
  /** Called with the document after every finished edit (and after undo / redo). */
  onChange: (doc: CanvasDoc) => void
  linkedCards: Map<string, CardRef> | undefined
  onLinkedIdsChange: (ids: string[]) => void
  onOpenCard: (card: CardRef) => void
  /** The Link a card tool and the style bar's link button ask the page for a card. */
  onPickCard: (purpose: "place" | "link") => void
  /** False while a dialog or the note panel has the keyboard. */
  shortcutsEnabled: boolean
}

/** The canvas itself. Holds nodes, edges and history; the page saves what it reports through onChange. */
export const Whiteboard = forwardRef<WhiteboardHandle, WhiteboardProps>(function Whiteboard(
  { initial, onChange, linkedCards, onLinkedIdsChange, onOpenCard, onPickCard, shortcutsEnabled },
  ref
) {
  // Read once: the page mounts a new whiteboard per card.
  const [start] = useState(() => toFlow(initial))
  const [nodes, setNodes] = useState<CanvasNode[]>(start.nodes)
  const [edges, setEdges] = useState<CanvasEdge[]>(start.edges)
  const [tool, setTool] = useState<Tool>("select")
  const [editingId, setEditingId] = useState<string | null>(null)
  const history = useRef<History<Snapshot>>(createHistory(snapshotOf(start.nodes, start.edges)))
  const [undoState, setUndoState] = useState({ undo: false, redo: false })
  const commitRequested = useRef(false)
  const flow = useReactFlow<CanvasNode, CanvasEdge>()
  const rootRef = useRef<HTMLDivElement>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const report = useCallback(
    (snapshot: Snapshot) => {
      onChangeRef.current({ version: 1, ...snapshot, viewport: flow.getViewport() })
    },
    [flow]
  )

  /** Ask for an undo step once the state from this event has rendered. */
  const requestCommit = useCallback(() => {
    commitRequested.current = true
  }, [])

  useEffect(() => {
    if (!commitRequested.current) return
    // Mid-drag or mid-resize states wait for the end of the gesture.
    if (nodes.some((n) => n.dragging || n.resizing)) return
    commitRequested.current = false
    const next = commit(history.current, snapshotOf(nodes, edges), sameSnapshot)
    if (next === history.current) return
    history.current = next
    setUndoState({ undo: canUndo(next), redo: canRedo(next) })
    report(next.present)
  }, [nodes, edges, report])

  // Live titles for linked cards come from the page.
  const linkedIds = useMemo(() => linkedCardIds(nodes), [nodes])
  const linkedKey = linkedIds.join(",")
  const onLinkedIdsChangeRef = useRef(onLinkedIdsChange)
  onLinkedIdsChangeRef.current = onLinkedIdsChange
  useEffect(() => {
    onLinkedIdsChangeRef.current(linkedKey ? linkedKey.split(",") : [])
  }, [linkedKey])

  const restore = useCallback(
    (h: History<Snapshot>) => {
      history.current = h
      const flowState = toFlow({ version: 1, ...h.present })
      setNodes(flowState.nodes)
      setEdges(flowState.edges)
      setEditingId(null)
      setUndoState({ undo: canUndo(h), redo: canRedo(h) })
      report(h.present)
    },
    [report]
  )
  const handleUndo = useCallback(() => restore(undo(history.current)), [restore])
  const handleRedo = useCallback(() => restore(redo(history.current)), [restore])

  // ── React Flow events ──────────────────────────────────────────────────────

  const onNodesChange = useCallback(
    (changes: NodeChangeset<CanvasNode>) => {
      setNodes((current) => changes.applyTo(current))
      for (const change of changes) {
        if (
          change.type === "remove" ||
          change.type === "add" ||
          change.type === "replace" ||
          (change.type === "position" && change.dragging === false) ||
          (change.type === "dimensions" && change.resizing === false)
        ) {
          requestCommit()
        }
      }
    },
    [requestCommit]
  )

  const onEdgesChange = useCallback(
    (changes: EdgeChangeset<CanvasEdge>) => {
      setEdges((current) => changes.applyTo(current))
      for (const change of changes) {
        if (change.type === "remove" || change.type === "add" || change.type === "replace") requestCommit()
      }
    },
    [requestCommit]
  )

  const onConnect = useCallback(
    (connection: Connection) => {
      if (connection.source === connection.target) return
      setEdges((current) => [
        ...current,
        {
          id: newId("e"),
          type: "arrow",
          source: connection.source,
          target: connection.target,
          sourceHandle: connection.sourceHandle,
          targetHandle: connection.targetHandle,
          data: {},
        },
      ])
      requestCommit()
    },
    [requestCommit]
  )

  /** Dropping a node in a frame puts it in the frame; dragging it out takes it back out. */
  const onNodeDragStop = useCallback(
    (_: unknown, __: CanvasNode, dragged: CanvasNode[]) => {
      setNodes((current) => reparent(current, new Set(dragged.map((n) => n.id))))
      requestCommit()
    },
    [requestCommit]
  )

  // ── Editing helpers shared with nodes, the style bar and the page ─────────

  const updateNodeData = useCallback(
    (id: string, patch: Partial<CanvasNodeData>) => {
      setNodes((current) => current.map((n) => (n.id === id ? { ...n, data: clean({ ...n.data, ...patch }) } : n)))
      requestCommit()
    },
    [requestCommit]
  )

  const updateEdgeData = useCallback(
    (id: string, patch: Partial<CanvasEdgeData>) => {
      setEdges((current) => current.map((e) => (e.id === id ? { ...e, data: clean({ ...e.data, ...patch }) } : e)))
      requestCommit()
    },
    [requestCommit]
  )

  const removeNode = useCallback(
    (id: string) => {
      setNodes((current) => current.filter((n) => n.id !== id && n.parentId !== id))
      setEdges((current) => current.filter((e) => e.source !== id && e.target !== id))
      requestCommit()
    },
    [requestCommit]
  )

  const selectedNodes = nodes.filter((n) => n.selected)
  const selectedEdges = edges.filter((e) => e.selected)

  function applyStyle(patch: StylePatch) {
    const nodeIds = new Set(selectedNodes.map((n) => n.id))
    const edgeIds = new Set(selectedEdges.map((e) => e.id))
    setNodes((current) =>
      current.map((n) => {
        if (!nodeIds.has(n.id)) return n
        const allowed: StylePatch = { ...patch }
        if (!isShape(n.type)) delete allowed.fill
        return { ...n, data: clean({ ...n.data, ...allowed }) }
      })
    )
    setEdges((current) =>
      current.map((e) => {
        if (!edgeIds.has(e.id)) return e
        const { color, dashed, strokeWidth } = patch
        return { ...e, data: clean({ ...e.data, ...clean({ color, dashed, strokeWidth }) }) }
      })
    )
    requestCommit()
  }

  function deleteSelection() {
    flow.deleteElements({ nodes: selectedNodes, edges: selectedEdges })
  }

  function addNode(node: CanvasNode, { edit = false } = {}) {
    setNodes((current) => {
      const next = orderNodes([...current.map((n) => (n.selected ? { ...n, selected: false } : n)), { ...node, selected: true }])
      // A new frame takes in what it was drawn around; anything else lands in the frame under it.
      return reparent(next, node.type === "frame" ? new Set(next.map((n) => n.id)) : new Set([node.id]))
    })
    setEdges((current) => current.map((e) => (e.selected ? { ...e, selected: false } : e)))
    if (edit) setEditingId(node.id)
    requestCommit()
  }

  function place(placement: Placement, { shiftKey }: { shiftKey: boolean }) {
    if (!isPlacingTool(tool)) return
    const node = nodeFor(tool, placement)
    if (!node) return
    addNode(node, { edit: tool === "text" || tool === "sticky" })
    // Draw keeps drawing; Shift keeps any other tool.
    if (tool !== "draw" && !shiftKey) setTool("select")
  }

  function changeTool(next: Tool) {
    setEditingId(null)
    if (next === "card") {
      onPickCard("place")
      return
    }
    setTool(next)
  }

  const handle: WhiteboardHandle = {
    insertDiagram(diagram) {
      const bounds = nodes.length > 0 ? flow.getNodesBounds(nodes) : null
      const center = flow.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
      const origin = bounds ? { x: bounds.x + bounds.width + INSERT_GAP, y: bounds.y } : { x: center.x - 300, y: center.y - 200 }
      const laid = layoutDiagram(diagram, origin)
      setNodes((current) =>
        orderNodes([
          ...current.map((n) => (n.selected ? { ...n, selected: false } : n)),
          ...laid.nodes.map((n) => (n.id === laid.frameId ? { ...n, selected: true } : n)),
        ])
      )
      setEdges((current) => [...current, ...laid.edges])
      requestCommit()
      // Waits until the new nodes are measured, then frames the diagram.
      void flow.fitView({ nodes: [{ id: laid.frameId }], padding: 0.15, maxZoom: 1, duration: 300 })
    },
    insertCard(card) {
      const center = flow.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
      const size = DEFAULT_SIZE.card
      addNode({
        id: newId(),
        type: "card",
        position: { x: center.x - size.width / 2, y: center.y - size.height / 2 },
        width: size.width,
        data: { cardId: card.id },
      })
      setTool("select")
    },
    linkSelection(card) {
      const target = selectedNodes.find((n) => isShape(n.type) || n.type === "sticky")
      if (target) updateNodeData(target.id, { cardId: card.id })
    },
    currentDoc: () => toDoc(nodes, edges, flow.getViewport()),
    async exportImage(format, title) {
      const viewport = rootRef.current?.querySelector<HTMLElement>(".react-flow__viewport")
      if (!viewport || nodes.length === 0) return false
      setEditingId(null)
      await exportCanvas(viewport, flow.getNodesBounds(nodes), format, title)
      return true
    },
  }
  const handleRef = useRef(handle)
  handleRef.current = handle
  useImperativeHandle(
    ref,
    () => ({
      insertDiagram: (d) => handleRef.current.insertDiagram(d),
      insertCard: (c) => handleRef.current.insertCard(c),
      linkSelection: (c) => handleRef.current.linkSelection(c),
      currentDoc: () => handleRef.current.currentDoc(),
      exportImage: (format, title) => handleRef.current.exportImage(format, title),
    }),
    []
  )

  const { spaceHeld } = useCanvasShortcuts({
    enabled: shortcutsEnabled,
    onTool: changeTool,
    onUndo: handleUndo,
    onRedo: handleRedo,
    onEscape: () => {
      setEditingId(null)
      if (tool !== "select") setTool("select")
      else {
        setNodes((current) => current.map((n) => (n.selected ? { ...n, selected: false } : n)))
        setEdges((current) => current.map((e) => (e.selected ? { ...e, selected: false } : e)))
      }
    },
  })

  const panning = tool === "hand" || spaceHeld
  const ui: CanvasUI = useMemo(
    () => ({ tool, editingId, setEditingId, updateNodeData, updateEdgeData, removeNode, linkedCards, openCard: onOpenCard }),
    [tool, editingId, updateNodeData, updateEdgeData, removeNode, linkedCards, onOpenCard]
  )
  const dragging = nodes.some((n) => n.dragging || n.resizing)
  const selectedLinkable = selectedNodes.length === 1 && (isShape(selectedNodes[0].type) || selectedNodes[0].type === "sticky")

  return (
    <CanvasContext.Provider value={ui}>
      <div ref={rootRef} className={cn("canvas-root relative size-full", tool === "arrow" && "canvas-tool-arrow", panning && "canvas-panning")}>
        <ReactFlow<CanvasNode, CanvasEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeDragStop={onNodeDragStop}
          onEdgeDoubleClick={(_, edge) => setEditingId(edge.id)}
          onDoubleClick={(e) => {
            // Double-click on empty canvas writes text there.
            if (tool !== "select" || !(e.target as HTMLElement).classList.contains("react-flow__pane")) return
            const at = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY })
            addNode({ id: newId(), type: "text", position: { x: at.x, y: at.y - 10 }, data: { label: "" } }, { edit: true })
          }}
          defaultViewport={(initial?.viewport as Viewport | undefined) ?? { x: 0, y: 0, zoom: 1 }}
          fitView={!initial?.viewport && start.nodes.length > 0}
          fitViewOptions={{ maxZoom: 1, padding: 0.2 }}
          minZoom={0.1}
          maxZoom={4}
          connectionMode={ConnectionMode.Loose}
          deleteKeyCode={["Backspace", "Delete"]}
          multiSelectionKeyCode={["Meta", "Control", "Shift"]}
          selectionKeyCode={null}
          panActivationKeyCode={null}
          selectionOnDrag={!panning}
          selectionMode={SelectionMode.Partial}
          panOnDrag={panning ? true : [1, 2]}
          panOnScroll
          zoomOnPinch
          zoomOnDoubleClick={false}
          nodesDraggable={!panning && tool !== "arrow"}
          nodesConnectable
          elementsSelectable={!panning}
          onlyRenderVisibleElements
          proOptions={{ hideAttribution: true }}
          connectionLineStyle={{ stroke: "var(--color-brand)", strokeWidth: 1.6 }}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="var(--color-canvas-dot)" bgColor="var(--color-canvas)" />
          <MiniMap<CanvasNode>
            pannable
            zoomable
            ariaLabel="Minimap"
            className="canvas-minimap"
            style={{ width: 188, height: 116 }}
            nodeColor={(n) => (n.type === "frame" ? "transparent" : n.type === "sticky" ? "var(--color-sticky-mark)" : colorVars(n.data.color).stroke)}
            nodeStrokeColor={(n) => (n.type === "frame" ? "var(--color-frame-border)" : "transparent")}
            nodeBorderRadius={2}
            maskColor="color-mix(in srgb, var(--color-brand) 6%, transparent)"
            maskStrokeColor="var(--color-brand)"
            maskStrokeWidth={1.5}
          />
        </ReactFlow>
        {isPlacingTool(tool) && <CreationOverlay tool={tool as PlacingTool} onPlace={place} />}
        <ToolBar tool={tool} onChange={changeTool} />
        {!dragging && !editingId && (selectedNodes.length > 0 || selectedEdges.length > 0) && (
          <StyleBar
            nodes={selectedNodes}
            edges={selectedEdges}
            onStyle={applyStyle}
            onLinkCard={selectedLinkable ? () => onPickCard("link") : null}
            onDelete={deleteSelection}
          />
        )}
        <ZoomControls canUndo={undoState.undo} canRedo={undoState.redo} onUndo={handleUndo} onRedo={handleRedo} />
      </div>
    </CanvasContext.Provider>
  )
})
