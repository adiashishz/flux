import type { ReactNode } from "react"

/** React events from portalled dialogs and menus still bubble through the component tree, so a dialog
 * rendered inside a card or board row would open the row on click, start a drag on pointerdown, or
 * open it on Enter. Wrap them in this. Escape is let through: base-ui closes popups from a document
 * listener, which a stopped event never reaches. */
export function EventBoundary({ children }: { children: ReactNode }) {
  return (
    <div
      className="contents"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={stopUnlessEscape}
    >
      {children}
    </div>
  )
}

export function stopUnlessEscape(e: React.KeyboardEvent) {
  if (e.key !== "Escape") e.stopPropagation()
}
