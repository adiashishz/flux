import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import * as aiApi from "@/services/aiApi"

export const connectorKey = ["ai", "connector"] as const

/** How often the desktop app looks for Claude's writes (and Settings' "Last used") while the connector is on. */
const POLL_MS = 4000

/** Settings → Connectors (desktop app only); also polled by useConnectorWrites. */
export function useConnector(enabled: boolean) {
  return useQuery({
    queryKey: connectorKey,
    queryFn: aiApi.getConnector,
    enabled,
    refetchInterval: (query) => (query.state.data?.on ? POLL_MS : false),
  })
}

export function useSetConnectorOn() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (on: boolean) => aiApi.setConnectorOn(on),
    onSuccess: (info) => queryClient.setQueryData(connectorKey, info),
  })
}
