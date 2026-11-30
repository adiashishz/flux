import { useQuery } from "@tanstack/react-query"
import * as dashboardApi from "@/services/dashboardApi"

export const dashboardKeys = {
  all: ["dashboard"] as const,
}

/** Refetched on every visit, like Home: it summarises every board. */
export function useDashboard() {
  return useQuery({ queryKey: dashboardKeys.all, queryFn: dashboardApi.getDashboard, staleTime: 0 })
}
