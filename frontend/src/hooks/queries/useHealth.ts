import { useQuery } from "@tanstack/react-query"
import * as healthApi from "@/services/healthApi"

/** The backend's version, for Settings → About in the web app. */
export function useHealth(enabled: boolean) {
  return useQuery({ queryKey: ["health"], queryFn: healthApi.getHealth, enabled, staleTime: Infinity })
}
