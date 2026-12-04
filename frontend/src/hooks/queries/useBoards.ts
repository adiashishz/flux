import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query"
import * as boardsApi from "@/services/boardsApi"
import { workspaceKeys } from "./useWorkspaces"
import { invalidateSummaries } from "./useHome"
import { cardKeys } from "./useCards"
import type { BoardTemplate } from "@/types"

export const boardKeys = {
  all: ["boards"] as const,
  detail: (id: string) => ["boards", id, "detail"] as const,
  pinned: ["boards", "pinned"] as const,
}

/** A board was created, renamed, pinned or deleted: every list that shows boards refetches.
 * ["boards"] and ["workspaces"] are prefixes, so board details, pinned boards and workspace details go too. */
export function invalidateBoardLists(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: boardKeys.all })
  qc.invalidateQueries({ queryKey: workspaceKeys.all })
  invalidateSummaries(qc)
}

export function useBoards() {
  return useQuery({ queryKey: boardKeys.all, queryFn: boardsApi.getBoards })
}

export function useBoard(id: string) {
  return useQuery({
    queryKey: boardKeys.detail(id),
    queryFn: () => boardsApi.getBoardDetail(id),
    enabled: !!id,
  })
}

export function usePinnedBoards() {
  return useQuery({ queryKey: boardKeys.pinned, queryFn: boardsApi.getPinnedBoards })
}

export function useCreatePersonalBoard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { title: string; description?: string; template?: BoardTemplate }) =>
      boardsApi.createBoard(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: boardKeys.all })
      invalidateSummaries(qc)
    },
  })
}

export function useUpdateBoard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: { title?: string; description?: string; pinned?: boolean } }) =>
      boardsApi.updateBoard(id, data),
    onSuccess: () => invalidateBoardLists(qc),
  })
}

export function useDeleteBoard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => boardsApi.deleteBoard(id),
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: boardKeys.detail(id) })
      invalidateBoardLists(qc)
      qc.invalidateQueries({ queryKey: cardKeys.pinned })
    },
  })
}

export function useCreateColumn(boardId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (title: string) => boardsApi.createColumn(boardId, title),
    onSuccess: () => qc.invalidateQueries({ queryKey: boardKeys.detail(boardId) }),
  })
}

export function useUpdateColumn(boardId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: { title?: string } }) =>
      boardsApi.updateColumn(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: boardKeys.detail(boardId) })
      qc.invalidateQueries({ queryKey: ["cards"] })
    },
  })
}

export function useDeleteColumn(boardId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => boardsApi.deleteColumn(id),
    onSuccess: () => {
      // The column's cards go with it.
      qc.invalidateQueries({ queryKey: boardKeys.detail(boardId) })
      qc.invalidateQueries({ queryKey: cardKeys.pinned })
      invalidateSummaries(qc)
    },
  })
}

export function useMoveColumn(boardId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { board_id: string; destination_index: number } }) =>
      boardsApi.moveColumn(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: boardKeys.detail(boardId) }),
  })
}

export function useMoveBoard(workspaceId?: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { destination_index: number } }) =>
      boardsApi.moveBoard(id, payload),
    onSuccess: () => {
      if (workspaceId) {
        qc.invalidateQueries({ queryKey: workspaceKeys.detail(workspaceId) })
      } else {
        qc.invalidateQueries({ queryKey: boardKeys.all })
      }
    },
  })
}
