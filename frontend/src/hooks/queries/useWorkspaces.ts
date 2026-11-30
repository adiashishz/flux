import { useQuery, useQueries, useMutation, useQueryClient } from "@tanstack/react-query"
import * as workspacesApi from "@/services/workspacesApi"
import { homeKeys } from "./useHome"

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
    mutationFn: (title: string) => workspacesApi.createWorkspace(title),
    onSuccess: () => qc.invalidateQueries({ queryKey: workspaceKeys.all }),
  })
}

export function useUpdateWorkspace() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: { title?: string } }) =>
      workspacesApi.updateWorkspace(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: workspaceKeys.all })
    },
  })
}

export function useDeleteWorkspace() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => workspacesApi.deleteWorkspace(id),
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: workspaceKeys.detail(id) })
      qc.invalidateQueries({ queryKey: workspaceKeys.all, exact: true })
    },
  })
}

export function useCreateBoard(workspaceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { title: string; description?: string }) => workspacesApi.createBoard(workspaceId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: workspaceKeys.detail(workspaceId) })
      qc.invalidateQueries({ queryKey: homeKeys.all })
    },
  })
}
