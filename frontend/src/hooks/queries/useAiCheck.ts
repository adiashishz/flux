import { useMutation } from "@tanstack/react-query"
import * as aiApi from "@/services/aiApi"
import type { AiCheckRequest } from "@/types"

/** Settings → AI → Test. The result (ok or the provider's error) is shown next to the button. */
export function useAiCheck() {
  return useMutation({
    mutationFn: (body?: AiCheckRequest) => aiApi.checkProvider(body),
    meta: { silentError: true, noRetry: true },
  })
}
