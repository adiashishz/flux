import { useEffect } from "react"
import { useParams } from "react-router-dom"
import { useUIStore } from "@/store/ui"

/**
 * A standalone note at /notes/:cardId. The note itself is the EditorPanel (always mounted in AppLayout),
 * which fills the main area on this route. This page only closes any board card left open in the panel,
 * so it doesn't reappear when you leave.
 */
export function NotePage() {
  const { cardId } = useParams()
  const closeEditor = useUIStore((s) => s.closeEditor)
  useEffect(() => closeEditor(), [cardId, closeEditor])
  return <div className="h-full bg-bg" />
}
