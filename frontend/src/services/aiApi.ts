import { api } from "./api"
import type { AiCheckRequest, AiCheckResult, AiDiagram, AiStatus, ChatEvent, ChatTurn, ConnectorInfo, PlanRun, SearchResult } from "@/types"
import { createSSEParser } from "@/utils/sse"

/** One model call; the canvas lays the result out and inserts it (nothing is saved here). */
export const createDiagram = (body: { prompt: string; card_id?: string }) =>
  api.post<AiDiagram>(`/ai/diagrams/`, body).then(r => r.data)

/** One short model call. Only the desktop app's body is used; elsewhere the configured provider is checked. */
export const checkProvider = (body?: AiCheckRequest) =>
  api.post<AiCheckResult>(`/ai/check/`, body ?? {}).then(r => r.data)

export const semanticSearch = (q: string) =>
  api.get<SearchResult[]>(`/ai/search/`, { params: { q } }).then(r => r.data)

export async function streamChat({
  messages,
  boardId,
  signal,
  onEvent,
}: {
  messages: ChatTurn[]
  boardId?: string
  signal: AbortSignal
  onEvent: (event: ChatEvent) => void
}) {
  const response = await fetch(`${api.defaults.baseURL}ai/chat/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, board_id: boardId }),
    signal,
  })

  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.detail ?? `The assistant request failed (${response.status}).`)
  }

  const feed = createSSEParser((message) => onEvent(JSON.parse(message.data) as ChatEvent))
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    feed(decoder.decode(value, { stream: true }))
  }
}

export const startPlan = (boardId: string, focus: string) =>
  api.post<PlanRun>(`/ai/plans/`, { board_id: boardId, focus }).then(r => r.data)

export const getRun = (id: string) =>
  api.get<PlanRun>(`/ai/runs/${id}/`).then(r => r.data)

export const getStatus = () =>
  api.get<AiStatus>(`/ai/status/`).then(r => r.data)

/** Desktop app only: the command that connects Claude Code to Flux's MCP server. */
export const getConnector = () =>
  api.get<ConnectorInfo>(`/ai/connector/`).then(r => r.data)

export const setConnectorOn = (on: boolean) =>
  api.patch<ConnectorInfo>(`/ai/connector/`, { on }).then(r => r.data)
