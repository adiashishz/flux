import type { DictationState } from "./useDictation"

/** A press at least this long is a hold: dictation stops when the key is let go. */
export const HOLD_MS = 300

interface KeyLike {
  code: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/** Ctrl+Shift+D (⌘⇧D on a Mac). By position (`code`), so it works whatever the keyboard layout types. */
export function isDictationKey(event: KeyLike, mac: boolean) {
  const mod = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
  return mod && event.shiftKey && !event.altKey && event.code === "KeyD"
}

/**
 * The dictation key, tapped or held:
 * - tap: start; tap again to stop.
 * - hold (HOLD_MS or longer): talk while it's held; letting go stops.
 * Pressing it while dictation is starting or finishing does nothing.
 */
export function createDictationKey(
  actions: { state: () => DictationState; start: () => void; stop: () => void },
  now: () => number = () => performance.now(),
) {
  // The press that started dictation, until its key comes up.
  let press: number | null = null

  return {
    down(repeat: boolean) {
      if (repeat) return
      const state = actions.state()
      if (state === "idle") {
        press = now()
        actions.start()
      } else if (state === "recording" && press === null) {
        actions.stop()
      }
    },
    /** The key came up, or the window lost the keyboard while it was held. */
    up() {
      if (press === null) return
      const held = now() - press
      press = null
      if (held >= HOLD_MS) actions.stop()
    },
  }
}
