import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import * as desktopApi from "@/services/desktopApi"
import { aiStatusKey } from "@/hooks/queries/useAiStatus"
import type { DesktopAiSettingsUpdate } from "@/types/desktop"

const infoKey = ["desktop", "info"] as const
const aiSettingsKey = ["desktop", "ai"] as const
const autostartKey = ["desktop", "autostart"] as const

export function useDesktopInfo(enabled: boolean) {
  return useQuery({ queryKey: infoKey, queryFn: desktopApi.getInfo, enabled, staleTime: Infinity })
}

export function useDesktopAiSettings(enabled: boolean) {
  return useQuery({ queryKey: aiSettingsKey, queryFn: desktopApi.getAiSettings, enabled })
}

/** Saving restarts the backend with the new settings; the AI status is fetched again afterwards. */
export function useSaveDesktopAiSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (update: DesktopAiSettingsUpdate) => desktopApi.saveAiSettings(update),
    meta: { silentError: true, noRetry: true },
    onSuccess: (saved) => {
      queryClient.setQueryData(aiSettingsKey, saved)
      queryClient.invalidateQueries({ queryKey: aiStatusKey })
    },
  })
}

export function useDesktopAutostart(enabled: boolean) {
  return useQuery({ queryKey: autostartKey, queryFn: desktopApi.getAutostart, enabled })
}

export function useSetDesktopAutostart() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (enabled: boolean) => desktopApi.setAutostart(enabled),
    onSuccess: (state) => queryClient.setQueryData(autostartKey, state),
  })
}
