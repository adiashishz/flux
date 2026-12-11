import fs from "node:fs"
import path from "node:path"
import { app, BrowserWindow, screen, type Rectangle } from "electron"

/**
 * Sticky notes: a note in its own small window that stays on top of everything. Which notes are stuck,
 * and where, is kept in stickies.json, so they come back when Flux starts again. Closing a sticky
 * unsticks it; quitting Flux keeps it.
 */

interface Saved {
  cardId: string
  bounds: Rectangle
  /** Shown on every workspace instead of the one it was opened on (off unless turned on in the sticky). */
  allWorkspaces?: boolean
}

const WIDTH = 360
const HEIGHT = 440
const file = () => path.join(app.getPath("userData"), "stickies.json")

const windows = new Map<string, BrowserWindow>()
/** Each sticky's "show on every workspace" switch, keyed by its window. */
const workspaceSwitches = new WeakMap<BrowserWindow, { get: () => boolean; set: (on: boolean) => boolean }>()
let saved: Saved[] = read()
let writeTimer: NodeJS.Timeout | undefined

function read(): Saved[] {
  try {
    const list = JSON.parse(fs.readFileSync(file(), "utf8"))
    return Array.isArray(list) ? list.filter((s) => typeof s?.cardId === "string" && s.bounds) : []
  } catch {
    return []
  }
}

function write() {
  clearTimeout(writeTimer)
  writeTimer = setTimeout(() => {
    try {
      fs.writeFileSync(file(), JSON.stringify(saved, null, 2))
    } catch { /* a read-only profile: stickies just won't come back after a restart */ }
  }, 300)
}

/** Top right of the screen, each new one a little lower so they don't cover each other. */
function defaultBounds(): Rectangle {
  const { workArea } = screen.getPrimaryDisplay()
  const step = (windows.size % 6) * 32
  return { x: workArea.x + workArea.width - WIDTH - 24 - step, y: workArea.y + 24 + step, width: WIDTH, height: HEIGHT }
}

/** Saved bounds still on a screen (a monitor may have been unplugged since). */
function onScreen(bounds: Rectangle) {
  return screen.getAllDisplays().some(({ workArea: a }) =>
    bounds.x < a.x + a.width && bounds.x + bounds.width > a.x && bounds.y < a.y + a.height && bounds.y + bounds.height > a.y
  )
}

/**
 * Whether a window can be put on every workspace: X11 (which Flux uses on a Wayland session, see main.ts) and
 * macOS. Native Wayland and Windows have no such call, so the sticky hides the button there.
 */
export function workspacesSupported() {
  if (process.platform === "darwin") return true
  if (process.platform !== "linux") return false
  return process.env.XDG_SESSION_TYPE !== "wayland" || process.argv.includes("--ozone-platform=x11")
}

/** The card ids that are stuck right now. */
export function stuckIds(): string[] {
  return [...windows.keys()]
}

interface Options {
  /** The page to load, e.g. http://127.0.0.1:port/sticky/<id>. */
  url: string
  preload: string
  icon: string
  /** Shared link and navigation rules (the main window's). */
  guard: (win: BrowserWindow) => void
  /** Told whenever the set of stuck notes changes. */
  onChange: () => void
  isQuitting: () => boolean
}

/** Stick a note to the screen, or bring its sticky to the front if it is already stuck. */
export function openSticky(cardId: string, options: Options, restoring?: Saved) {
  const existing = windows.get(cardId)
  if (existing) {
    if (existing.isMinimized()) existing.restore()
    existing.show()
    existing.focus()
    return
  }

  const entry = restoring ?? saved.find((s) => s.cardId === cardId)
  const remembered = entry?.bounds
  let allWorkspaces = !!entry?.allWorkspaces && workspacesSupported()
  const place = remembered && onScreen(remembered) ? remembered : defaultBounds()
  const win = new BrowserWindow({
    ...place,
    minWidth: 260,
    minHeight: 180,
    frame: false,
    alwaysOnTop: true,
    title: "Flux note",
    icon: options.icon,
    show: false,
    webPreferences: {
      preload: options.preload,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  })
  // "floating" keeps it above ordinary windows (needs XWayland on GNOME; see main.ts).
  win.setAlwaysOnTop(true, "floating")
  options.guard(win)
  win.once("ready-to-show", () => {
    win.show()
    // After show: X11 window managers act on the workspace hint of a mapped window.
    if (allWorkspaces) win.setVisibleOnAllWorkspaces(true)
  })

  const remember = () => {
    const entry: Saved = { cardId, bounds: win.getNormalBounds(), ...(allWorkspaces && { allWorkspaces }) }
    saved = [...saved.filter((s) => s.cardId !== cardId), entry]
    write()
  }
  win.on("moved", remember)
  win.on("resized", remember)
  win.on("closed", () => {
    windows.delete(cardId)
    // Closed by you: unstuck. Closed because Flux is quitting: it comes back next time.
    if (!options.isQuitting()) {
      saved = saved.filter((s) => s.cardId !== cardId)
      write()
    }
    options.onChange()
  })

  windows.set(cardId, win)
  workspaceSwitches.set(win, {
    get: () => allWorkspaces,
    set: (on) => {
      allWorkspaces = on && workspacesSupported()
      win.setVisibleOnAllWorkspaces(allWorkspaces)
      remember()
      return allWorkspaces
    },
  })
  remember()
  win.loadURL(options.url)
  options.onChange()
}

/** The sticky's workspace setting, for its own window (null when the window isn't a sticky). */
export function stickyWorkspaces(win: BrowserWindow | null) {
  const toggle = win && workspaceSwitches.get(win)
  return toggle ? { supported: workspacesSupported(), allWorkspaces: toggle.get() } : null
}

/** Show a sticky on every workspace, or only on the one you're on; returns the new state. */
export function setStickyWorkspaces(win: BrowserWindow | null, on: boolean) {
  const toggle = win && workspaceSwitches.get(win)
  return toggle ? toggle.set(on) : false
}

export function closeSticky(cardId: string) {
  windows.get(cardId)?.close()
}

/** Reopen the notes that were stuck when Flux last quit. */
export function restoreStickies(options: (cardId: string) => Options) {
  for (const entry of read()) openSticky(entry.cardId, options(entry.cardId), entry)
}
