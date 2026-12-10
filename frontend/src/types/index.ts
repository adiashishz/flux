/** Workspace tile colour; same palette (and tokens) as tags. */
export type WorkspaceColor = TagColor

export interface Workspace {
  id: string
  title: string
  color: WorkspaceColor
  created_at: string
  updated_at: string
  board_count: number
}

export interface WorkspaceDetail extends Workspace {
  boards: Board[]
}

export interface Board {
  id: string
  title: string
  description?: string
  workspace_id: string | null
  position: number
  created_at: string
  updated_at: string
  column_count: number
  /** Board list endpoints only: progress across the board's cards. */
  card_count: number
  done_count: number
  /** Latest card edit on the board, or null when it has no cards. */
  last_activity_at: string | null
  pinned: boolean
}

/** How a new board starts: "simple" adds To do / In progress / Done. */
export type BoardTemplate = "simple" | "empty"

/** A board pinned to the sidebar. */
export interface PinnedBoard {
  id: string
  title: string
  workspace_id: string | null
  workspace_title: string | null
  workspace_color: WorkspaceColor | null
  pinned_at: string
}

export type TagColor = "blue" | "purple" | "green" | "amber" | "red" | "gray"

export interface Tag {
  id: string
  name: string
  color: TagColor
}

/** A note opens in the note panel; a canvas opens as a whiteboard at /boards/:id/canvas/:cardId. */
export type CardKind = "note" | "canvas"

export interface Card {
  id: string
  column_id: string
  kind: CardKind
  title: string
  description?: string
  content_preview: string
  position: number
  /** Calendar day "YYYY-MM-DD", or null. */
  due_date: string | null
  pinned: boolean
  /** Counted by the server from the note's checklist items on every save. */
  checklist_done: number
  checklist_total: number
  tags: Tag[]
  created_at: string
  updated_at: string
}

/** Where a card lives. All null for a standalone note (a note on no board, listed under Notes). */
export interface CardPlace {
  column_title: string | null
  board_id: string | null
  board_title: string | null
  workspace_id: string | null
}

/** A pinned card with enough board context to open it from the sidebar. */
export interface PinnedCard extends CardPlace {
  id: string
  kind: CardKind
  title: string
  due_date: string | null
  pinned_at: string
}

export interface CardDetail extends Omit<Card, "column_id"> {
  /** null for a standalone note */
  column_id: string | null
  content_markdown: string
  /** The whiteboard of a canvas card; null for notes. */
  canvas: CanvasDoc | null
  column_title: string | null
}

/** A standalone note in the sidebar's Notes list. */
export interface Note {
  id: string
  kind: CardKind
  title: string
  /** The note's first words, plain text */
  content_preview: string
  pinned: boolean
  /** Checklist items, counted by the server on every save */
  checklist_done: number
  checklist_total: number
  created_at: string
  updated_at: string
}

/** Stroke colours a canvas shape or arrow can use. */
export type CanvasColor = "ink" | "indigo" | "green" | "red" | "violet"

export type CanvasNodeType = "rect" | "ellipse" | "diamond" | "database" | "sticky" | "text" | "frame" | "draw" | "card"

/** What a canvas node keeps in `data`. Each type uses the fields it needs. */
export interface CanvasNodeData {
  label?: string
  sublabel?: string
  color?: CanvasColor
  fill?: boolean
  dashed?: boolean
  strokeWidth?: number
  fontSize?: "s" | "m" | "l"
  /** draw: points in a viewBox of `box` (the stroke's size when drawn); the node scales it. */
  points?: [number, number][]
  box?: [number, number]
  /** card: the linked card. */
  cardId?: string
  [key: string]: unknown
}

export interface CanvasEdgeData {
  label?: string
  color?: CanvasColor
  dashed?: boolean
  strokeWidth?: number
  [key: string]: unknown
}

/** The saved whiteboard (Card.canvas). Nodes and edges are React Flow's, minus their runtime fields. */
export interface CanvasDoc {
  version: 1
  nodes: {
    id: string
    type: CanvasNodeType
    position: { x: number; y: number }
    width?: number
    height?: number
    parentId?: string
    data: CanvasNodeData
  }[]
  edges: {
    id: string
    source: string
    target: string
    sourceHandle?: string | null
    targetHandle?: string | null
    data: CanvasEdgeData
  }[]
  viewport?: { x: number; y: number; zoom: number }
}

/** POST /ai/diagrams/ — shapes and arrows without positions; the canvas lays them out. */
export interface AiDiagram {
  title: string
  nodes: { id: string; label: string; sublabel: string; shape: "rect" | "ellipse" | "diamond" | "database"; color: CanvasColor }[]
  edges: { source: string; target: string; label: string; dashed: boolean }[]
}

export interface Column {
  id: string
  board_id: string
  title: string
  position: number
  card_count: number
  cards: Card[]
}

export interface BoardDetail extends Board {
  columns: Column[]
}

export interface SearchResult extends CardPlace {
  id: string
  kind: CardKind
  title: string
  content_preview: string
  column_id: string | null
  score: number
}

export interface ChatTurn {
  role: "user" | "assistant"
  content: string
}

export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "tool_call"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; id: string; name: string; ok: boolean; result: Record<string, unknown> }
  | { type: "confirmation_required"; action: "delete_card"; card_id: string; title: string; board_id: string | null }
  | { type: "done"; stop_reason: string | null; iterations: number; usage: { input_tokens: number; output_tokens: number } }
  | { type: "error"; message: string }

export type RunStatus = "queued" | "running" | "succeeded" | "failed"

export interface PlanStep {
  name: string
  status: "running" | "done" | "failed"
  detail: string
}

export interface PlanItem {
  card_id: string
  title: string
  day: string
  reason: string
}

export interface PlanResult {
  board_id: string
  column_id: string
  card_id: string
  created_column: boolean
  summary: string
  items: PlanItem[]
}

export interface PlanRun {
  id: string
  status: RunStatus
  steps: PlanStep[]
  result: PlanResult | null
  error_message: string
}

export interface AiStatus {
  enabled: boolean
  configured: boolean
  provider: string
  model: string
  problem: string | null
}

/** Settings → Connectors (GET /ai/connector/): connecting Claude Code to the desktop app's MCP server. */
export interface ConnectorInfo {
  /** The connector exists (desktop app only). */
  enabled: boolean
  /** Switched on in Settings; when off, Flux refuses Claude Code's requests. */
  on: boolean
  /** The last tool call, ISO time, and which tool. Health checks don't count. */
  last_used_at: string | null
  last_tool: string | null
  /** When Claude last changed something, and the last few cards it wrote (the app refreshes from these). */
  last_write_at: string | null
  recent_writes: { card_id: string; at: string }[]
  url: string | null
  /** The `claude mcp add …` line, key included. */
  command: string | null
  tools: { name: string; description: string; read_only: boolean }[]
}

/** Settings → AI → Test (POST /ai/check/). The desktop app may send settings that aren't saved yet. */
export interface AiCheckRequest {
  provider: string
  model?: string
  base_url?: string
  api_key?: string
}

export type AiCheckResult =
  | { ok: true; provider: string; model: string; latency_ms: number }
  | { ok: false; provider?: string; model?: string; error: string }

export interface Health {
  ok: boolean
  version: string
}

/** A card as Home lists it, with enough board context to open it. */
export interface HomeCard {
  id: string
  kind: CardKind
  title: string
  due_date: string | null
  pinned: boolean
  checklist_done: number
  checklist_total: number
  updated_at: string
  column_id: string
  column_title: string
  board_id: string
  board_title: string
  workspace_id: string | null
}

export interface HomeBoard extends Board {
  workspace_title: string | null
  columns: { id: string; title: string; is_done: boolean }[]
}

export interface HomeData {
  today: string
  boards: HomeBoard[]
  /** Standalone notes, most recently edited first */
  notes: Note[]
}

export type ColumnStatus = "todo" | "in_progress" | "review" | "done"

export type StatusCounts = Record<ColumnStatus, number>

export interface DashboardBoard extends Board {
  workspace_title: string | null
  workspace_color: WorkspaceColor | null
  todo_count: number
  in_progress_count: number
  review_count: number
  due_week_count: number
  overdue_count: number
}

export interface DashboardGroup extends StatusCounts {
  /** Workspace id, or "personal" */
  key: string
  title: string
}

export interface DashboardTotals extends StatusCounts {
  boards: number
  workspaces: number
  cards: number
  open: number
  due_week: number
  overdue: number
}

/** Open cards (not in a done column) for the Dashboard's summary sentence. */
export interface DashboardSummary {
  open_cards: number
  active_boards: number
  due_today: number
  overdue: number
  quiet: number
}

export interface DashboardData {
  today: string
  summary: DashboardSummary
  totals: DashboardTotals
  groups: DashboardGroup[]
  boards: DashboardBoard[]
  /** Open cards due this week, overdue included, earliest first */
  due: HomeCard[]
  /** Open cards, most recently edited first */
  recent: HomeCard[]
  /** Open cards untouched for 14+ days, oldest first */
  quiet: HomeCard[]
}

/** A card as a link target: enough to show its title and open it. */
export interface CardRef extends CardPlace {
  id: string
  kind: CardKind
  title: string
}

export interface Backlink extends CardRef {
  /** The linking block's text, with the link shown as this card's title. */
  snippet: string
}

/** Dictation (desktop app): one speech-to-text model, downloaded on demand. */
export interface VoiceModel {
  id: "live" | "small.en" | "base.en"
  /** Live, Accurate or Fast. */
  label: string
  /** Words appear while the user speaks (the others transcribe when they stop). */
  live: boolean
  size_mb: number
  ready: boolean
  downloading: boolean
  /** 0–1 while downloading. */
  progress: number
  error: string | null
}

/** Settings → Voice. `terms`: the words Whisper is steered towards (extra words, then Flux's own names). */
export interface VoiceInfo {
  model: VoiceModel["id"]
  extra_terms: string
  models: VoiceModel[]
  loaded: VoiceModel["id"] | null
  terms: string[]
}

export interface VoiceWarmResult {
  /** false: the chosen model isn't downloaded. */
  ready: boolean
  model: VoiceModel["id"]
  /** The live model: dictate over its socket instead of recording. */
  live: boolean
  warming: boolean
}
