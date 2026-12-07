import { api } from "./api"
import type { Backlink, CanvasDoc, Card, CardDetail, CardKind, CardRef, PinnedCard, SearchResult } from "@/types"

export type CardUpdate = Partial<Pick<CardDetail, "title" | "description" | "content_markdown" | "due_date" | "pinned">> & {
  tag_ids?: string[]
  canvas?: CanvasDoc
}

export const getCard = (id: string) =>
  api.get<CardDetail>(`/cards/${id}/`).then(r => r.data)

export const createCard = (columnId: string, title: string, kind: CardKind = "note") =>
  api.post<Card>(`/columns/${columnId}/cards/`, { title, kind }).then(r => r.data)

export const updateCard = (id: string, data: CardUpdate) =>
  api.patch<CardDetail>(`/cards/${id}/`, data).then(r => r.data)

export const getPinnedCards = () =>
  api.get<PinnedCard[]>(`/cards/pinned/`).then(r => r.data)

export const deleteCard = (id: string) =>
  api.delete(`/cards/${id}/`).then(r => r.data)

export const moveCard = (id: string, payload: { source_column_id: string; destination_column_id: string; destination_index: number }) =>
  api.post<Card>(`/cards/${id}/move/`, payload).then(r => r.data)

/** Keyword search on card titles (the [[ link menu). Semantic search lives in aiApi. */
export const searchTitles = (q: string) =>
  api.get<Omit<SearchResult, "score">[]>(`/search/`, { params: { q } }).then(r => r.data)

export const lookupCards = (ids: string[]) =>
  api.get<CardRef[]>(`/cards/lookup/`, { params: { ids: ids.join(",") } }).then(r => r.data)

export const getBacklinks = (id: string) =>
  api.get<Backlink[]>(`/cards/${id}/backlinks/`).then(r => r.data)
