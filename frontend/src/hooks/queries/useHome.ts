import { useQuery } from "@tanstack/react-query"
import * as homeApi from "@/services/homeApi"

export const homeKeys = {
  all: ["home"] as const,
}

/** Refetched on every visit: Home summarises edits made anywhere else. */
export function useHome() {
  return useQuery({ queryKey: homeKeys.all, queryFn: homeApi.getHome, staleTime: 0 })
}
