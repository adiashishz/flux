import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import * as voiceApi from "@/services/voiceApi"
import type { VoiceModel } from "@/types"

export const voiceKey = ["ai", "voice"] as const

/** Settings → Voice (desktop app only). Polls while a model downloads, for the progress bar. */
export function useVoice(enabled: boolean) {
  return useQuery({
    queryKey: voiceKey,
    queryFn: voiceApi.getVoice,
    enabled,
    staleTime: 0,
    refetchInterval: (query) => (query.state.data?.models.some((m) => m.downloading) ? 1000 : false),
  })
}

export function useUpdateVoice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: voiceApi.updateVoice,
    onSuccess: (info) => queryClient.setQueryData(voiceKey, info),
  })
}

export function useDownloadVoiceModel() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: VoiceModel["id"]) => voiceApi.downloadModel(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: voiceKey }),
  })
}

export function useRemoveVoiceModel() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: VoiceModel["id"]) => voiceApi.removeModel(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: voiceKey }),
  })
}

/** What the note editors need to dictate: load the model as recording starts, then turn audio into text.
 * Undefined outside the desktop app (no mic button). Errors are the dictation's to show (silentError). */
export function useDictationSource(enabled: boolean) {
  const { mutateAsync: warm } = useMutation({ mutationFn: voiceApi.warm, meta: { silentError: true } })
  const { mutateAsync: transcribe } = useMutation({
    mutationFn: voiceApi.transcribe,
    meta: { silentError: true, noRetry: true },
  })
  return enabled ? { warm, transcribe, openLive: voiceApi.openLiveDictation } : undefined
}
