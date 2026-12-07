import { useMutation } from "@tanstack/react-query"
import * as aiApi from "@/services/aiApi"

/** Diagram with AI. The dialog shows its own errors, and re-sending would spend another model call. */
export function useCreateDiagram() {
  return useMutation({
    mutationFn: aiApi.createDiagram,
    meta: { silentError: true, noRetry: true },
  })
}
