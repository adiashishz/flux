import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import * as notesApi from "@/services/notesApi"
import { invalidateSummaries } from "./useHome"

export const noteKeys = {
  all: ["notes"] as const,
}

/** Standalone notes for the sidebar, newest first. */
export function useNotes() {
  return useQuery({ queryKey: noteKeys.all, queryFn: notesApi.getNotes })
}

export function useCreateNote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (title?: string) => notesApi.createNote(title),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: noteKeys.all })
      // Home lists notes too.
      invalidateSummaries(qc)
    },
  })
}
