import { TOOLS } from "@/features/canvas/components/ToolBar"
import { isMac } from "@/utils/platform"

/**
 * Every keyboard shortcut, for Settings → Shortcuts. The handlers live with their features
 * (SearchDialog, AIPanel, EditorPanel, AppLayout, ActionsMenu, useCanvasShortcuts): add new ones here too.
 */
export interface Shortcut {
  label: string
  keys: string[]
}

export interface ShortcutGroup {
  title: string
  shortcuts: Shortcut[]
}

export function shortcutGroups(mac = isMac): ShortcutGroup[] {
  const mod = mac ? "⌘" : "Ctrl"
  const shift = mac ? "⇧" : "Shift"
  return [
    {
      title: "Anywhere",
      shortcuts: [
        { label: "Search", keys: [mod, "K"] },
        { label: "Ask AI", keys: [mod, "J"] },
        { label: "Settings", keys: [mod, ","] },
        { label: "Ask AI about a search", keys: [mod, "↵"] },
      ],
    },
    {
      title: "Notes",
      shortcuts: [
        { label: "Focus mode on or off", keys: [mod, shift, "F"] },
        { label: "Leave focus mode, then close", keys: ["Esc"] },
        { label: "Dictate: tap to start, tap again to stop (desktop app)", keys: [mod, shift, "D"] },
        { label: "Dictate: hold to talk, let go to stop", keys: [mod, shift, "D"] },
      ],
    },
    {
      title: "Menus",
      shortcuts: [
        { label: "Rename", keys: ["F2"] },
        { label: "Delete", keys: ["⌫"] },
      ],
    },
    {
      title: "Canvas",
      shortcuts: [
        ...TOOLS.map((t) => ({ label: t.label, keys: [t.key] })),
        { label: "Undo", keys: [mod, "Z"] },
        { label: "Redo", keys: [mod, shift, "Z"] },
        { label: "Pan (hold)", keys: ["Space"] },
        { label: "Delete selection", keys: ["⌫"] },
        { label: "Back to Select", keys: ["Esc"] },
      ],
    },
  ]
}
