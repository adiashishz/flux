export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)

/** Label for the primary modifier key in shortcut hints: "⌘" on Apple devices, "Ctrl " elsewhere. */
export const MOD_KEY = isMac ? "⌘" : "Ctrl "
