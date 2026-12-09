import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import * as cardsApi from "@/services/cardsApi"
import { boardKeys } from "./useBoards"
import { invalidateSummaries } from "./useHome"
import { noteKeys } from "./useNotes"
import type { BoardDetail, CardDetail, CardKind } from "@/types"

export const cardKeys = {
  detail: (id: string) => ["cards", id] as const,
  pinned: ["cards", "pinned"] as const,
  lookup: (ids: string[]) => ["cards", "lookup", ...ids] as const,
  backlinks: (id: string) => ["cards", "backlinks", id] as const,
}

/** Current titles for the cards a note links to. */
export function useCardLookup(ids: string[]) {
  const sorted = [...ids].sort()
  return useQuery({
    queryKey: cardKeys.lookup(sorted),
    queryFn: () => cardsApi.lookupCards(sorted),
    enabled: sorted.length > 0,
    staleTime: 30_000,
  })
}

export function useBacklinks(id: string | null) {
  return useQuery({
    queryKey: cardKeys.backlinks(id ?? ""),
    queryFn: () => cardsApi.getBacklinks(id!),
    enabled: !!id,
    staleTime: 0,
  })
}

export function usePinnedCards() {
  return useQuery({ queryKey: cardKeys.pinned, queryFn: cardsApi.getPinnedCards })
}

export function useCard(id: string | null) {
  return useQuery({
    queryKey: cardKeys.detail(id ?? ""),
    queryFn: () => cardsApi.getCard(id!),
    enabled: !!id,
  })
}

export function useCreateCard(boardId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ columnId, title, kind }: { columnId: string; title: string; kind?: CardKind }) =>
      cardsApi.createCard(columnId, title, kind),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: boardKeys.detail(boardId) })
      invalidateSummaries(qc)
    },
  })
}

/** autosave: the note editor's saves; a failed one isn't offered a Retry, since the next edit saves anyway
 * and re-sending old content could overwrite newer text. */
export function useUpdateCard(boardId?: string, { autosave = false }: { autosave?: boolean } = {}) {
  const qc = useQueryClient()
  return useMutation({
    meta: { noRetry: autosave },
    mutationFn: ({ id, data }: { id: string; data: cardsApi.CardUpdate }) =>
      cardsApi.updateCard(id, data),
    onSuccess: (updatedCard, { id, data }) => {
      qc.setQueryData(cardKeys.detail(id), updatedCard)
      // Titles shown in links and "Linked from" lists may have changed.
      qc.invalidateQueries({ queryKey: ["cards", "lookup"] })
      qc.invalidateQueries({ queryKey: ["cards", "backlinks"] })
      invalidateSummaries(qc)
      // The sidebar's Pinned list shows titles and due dates too.
      if ("pinned" in data || "title" in data || "due_date" in data) {
        qc.invalidateQueries({ queryKey: cardKeys.pinned })
      }
      // The sidebar's Notes list shows standalone notes' titles.
      if (updatedCard.column_id === null && "title" in data) qc.invalidateQueries({ queryKey: noteKeys.all })
      if (boardId) {
        // The board keeps previews only, not the note or the canvas.
        // column_id too: a card in the board cache always has one, and moves refetch the board anyway.
        const { content_markdown: _note, canvas: _canvas, column_title: _column, column_id: _columnId, ...summary } = updatedCard as CardDetail
        qc.setQueryData<BoardDetail>(boardKeys.detail(boardId), (old) => {
          if (!old) return old
          return {
            ...old,
            columns: old.columns.map(col => ({
              ...col,
              cards: col.cards.map(c =>
                c.id === id ? { ...c, ...summary } : c
              ),
            })),
          }
        })
      }
    },
  })
}

export function useDeleteCard(boardId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => cardsApi.deleteCard(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: boardKeys.detail(boardId) })
      qc.invalidateQueries({ queryKey: cardKeys.pinned })
      qc.invalidateQueries({ queryKey: noteKeys.all })
      invalidateSummaries(qc)
    },
  })
}

export function useMoveCard(boardId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { source_column_id: string; destination_column_id: string; destination_index: number } }) =>
      cardsApi.moveCard(id, payload),
    onSuccess: (_, { id }) => {
      qc.invalidateQueries({ queryKey: boardKeys.detail(boardId) })
      // The open note shows the card's column, so refresh it too.
      qc.invalidateQueries({ queryKey: cardKeys.detail(id) })
      invalidateSummaries(qc)
    },
  })
}
