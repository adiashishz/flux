import { useEffect, useRef, useState } from "react"
import type { Tool } from "./model"
import { TOOLS } from "./components/ToolBar"

const KEY_TO_TOOL = new Map(TOOLS.map((t) => [t.key.toLowerCase(), t.tool]))

/** Typing in a field, a dialog, a menu or the note panel isn't a canvas shortcut. */
function ignored(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null
  if (!target) return false
  if (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return true
  return !!target.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], aside')
}

/**
 * Tool keys (V H R O D A P T S F L), ⌘Z / ⌘⇧Z (and ⌘Y) for undo and redo, and Esc to go back to
 * Select. Holding Space pans like the Hand tool; the returned flag says it's held.
 * Escape is never stopped from propagating (base-ui closes popups from a document listener).
 * New keys go in Settings → Shortcuts too (features/settings/shortcuts.ts).
 */
export function useCanvasShortcuts({
  enabled,
  onTool,
  onUndo,
  onRedo,
  onEscape,
}: {
  enabled: boolean
  onTool: (tool: Tool) => void
  onUndo: () => void
  onRedo: () => void
  onEscape: () => void
}) {
  const [spaceHeld, setSpaceHeld] = useState(false)
  const handlers = useRef({ onTool, onUndo, onRedo, onEscape })
  handlers.current = { onTool, onUndo, onRedo, onEscape }

  useEffect(() => {
    if (!enabled) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || ignored(e)) return
      const h = handlers.current
      const mod = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()
      if (mod && key === "z") {
        e.preventDefault()
        if (e.shiftKey) h.onRedo()
        else h.onUndo()
        return
      }
      if (mod && key === "y") {
        e.preventDefault()
        h.onRedo()
        return
      }
      if (e.key === "Escape") {
        h.onEscape()
        return
      }
      if (e.key === " " && !e.repeat) {
        e.preventDefault()
        setSpaceHeld(true)
        return
      }
      if (mod || e.altKey) return
      const tool = KEY_TO_TOOL.get(key)
      if (tool) {
        e.preventDefault()
        h.onTool(tool)
      }
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.key === " ") setSpaceHeld(false)
    }
    function onBlur() {
      setSpaceHeld(false)
    }
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    window.addEventListener("blur", onBlur)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
      window.removeEventListener("blur", onBlur)
    }
  }, [enabled])

  return { spaceHeld }
}
