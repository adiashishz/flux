import { useQuery, type QueryClient } from "@tanstack/react-query"
import * as homeApi from "@/services/homeApi"
import { dashboardKeys } from "./useDashboard"

export const homeKeys = {
  all: ["home"] as const,
}

/** Refetched on every visit: Home summarises edits made anywhere else. */
export function useHome() {
  return useQuery({ queryKey: homeKeys.all, queryFn: homeApi.getHome, staleTime: 0 })
}

/** Home and the Dashboard summarise every board; call after any card or board change. */
export function invalidateSummaries(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: homeKeys.all })
  qc.invalidateQueries({ queryKey: dashboardKeys.all })
}
