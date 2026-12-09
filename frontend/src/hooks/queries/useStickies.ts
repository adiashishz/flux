import { useCallback } from "react"
import { useQuery } from "@tanstack/react-query"
import * as desktopApi from "@/services/desktopApi"

export const stickyKeys = {
  all: ["desktop", "stickies"] as const,
}

/** Ids of the notes stuck to the screen (desktop app only; always empty on the web). Kept fresh by
 *  useDesktopSync, which refetches when the shell says the set changed. */
export function useStickies() {
  const desktop = desktopApi.isDesktop()
  const { data } = useQuery({
    queryKey: stickyKeys.all,
    queryFn: desktopApi.getStickies,
    enabled: desktop,
    staleTime: Infinity,
  })
  const ids = data ?? []
  const isStuck = useCallback((cardId: string | null | undefined) => !!cardId && ids.includes(cardId), [ids])
  return { canStick: desktop, ids, isStuck }
}
