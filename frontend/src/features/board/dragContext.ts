import { createContext } from "react"

/** True while the board is filtered: hidden cards would make drop positions wrong, so dragging is off. */
export const DragDisabledContext = createContext(false)
