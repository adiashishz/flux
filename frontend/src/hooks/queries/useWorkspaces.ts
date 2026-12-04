import { useQuery, useQueries, useMutation, useQueryClient } from "@tanstack/react-query"
import * as workspacesApi from "@/services/workspacesApi"
import { invalidateSummaries } from "./useHome"
import { boardKeys } from "./useBoards"
import { cardKeys } from "./useCards"
import type { BoardTemplate, WorkspaceColor } from "@/types"

export const workspaceKeys = {
  all: ["workspaces"] as const,
  detail: (id: string) => ["workspaces", id, "detail"] as const,
}

export function useWorkspaces() {
  return useQuery({ queryKey: workspaceKeys.all, queryFn: workspacesApi.getWorkspaces })
}

export function useWorkspace(id: string | undefined) {
  return useQuery({
    queryKey: workspaceKeys.detail(id ?? ""),
    queryFn: () => workspacesApi.getWorkspaceDetail(id!),
    enabled: !!id,
  })
}

/** Details (with boards) for several workspaces at once, e.g. the ones expanded in the sidebar. */
export function useWorkspaceDetails(ids: string[]) {
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: workspaceKeys.detail(id),
      queryFn: () => workspacesApi.getWorkspaceDetail(id),
    })),
  })
}

export function useCreateWorkspace() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { title: string; color?: WorkspaceColor }) => workspacesApi.createWorkspace(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: workspaceKeys.all }),
  })
}

export function useUpdateWorkspace() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: { title?: string; color?: WorkspaceColor } }) =>
      workspacesApi.updateWorkspace(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: workspaceKeys.all })
      // Pinned boards and the dashboard show the workspace's name and colour.
      qc.invalidateQueries({ queryKey: boardKeys.pinned })
      invalidateSummaries(qc)
    },
  })
}

export function useDeleteWorkspace() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => workspacesApi.deleteWorkspace(id),
    onSuccess: (_, id) => {
      // Its boards, columns and cards are deleted with it.
      qc.removeQueries({ queryKey: workspaceKeys.detail(id) })
      qc.invalidateQueries({ queryKey: workspaceKeys.all, exact: true })
      qc.invalidateQueries({ queryKey: boardKeys.pinned })
      qc.invalidateQueries({ queryKey: cardKeys.pinned })
      invalidateSummaries(qc)
    },
  })
}

export function useCreateBoard(workspaceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { title: string; description?: string; template?: BoardTemplate }) =>
      workspacesApi.createBoard(workspaceId, data),
    onSuccess: () => {
      // Prefix: the workspace list (board_count) and this workspace's detail.
      qc.invalidateQueries({ queryKey: workspaceKeys.all })
      invalidateSummaries(qc)
    },
  })
}
