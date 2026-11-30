import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import * as tagsApi from "@/services/tagsApi"
import type { Tag } from "@/types"

export const tagKeys = {
  all: ["tags"] as const,
}

export function useTags() {
  return useQuery({ queryKey: tagKeys.all, queryFn: tagsApi.getTags })
}

export function useCreateTag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: tagsApi.createTag,
    onSuccess: () => qc.invalidateQueries({ queryKey: tagKeys.all }),
  })
}

/** Renaming or recolouring shows on every card, so boards and notes refetch too. */
export function useUpdateTag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Pick<Tag, "name" | "color">> }) => tagsApi.updateTag(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tagKeys.all })
      qc.invalidateQueries({ queryKey: ["boards"] })
      qc.invalidateQueries({ queryKey: ["cards"] })
    },
  })
}

export function useDeleteTag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: tagsApi.deleteTag,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tagKeys.all })
      qc.invalidateQueries({ queryKey: ["boards"] })
      qc.invalidateQueries({ queryKey: ["cards"] })
    },
  })
}
