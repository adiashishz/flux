import { createContext } from "react"
import type { CardRef } from "@/types"

export interface NoteLinkContextValue {
  /** Current card info by id; undefined while loading. */
  cards: Map<string, CardRef> | undefined
  onOpen: (card: CardRef) => void
}

/** Supplied by EditorPanel (the data owner); read by the noteLink chips inside the editor. */
export const NoteLinkContext = createContext<NoteLinkContextValue>({ cards: undefined, onOpen: () => {} })
