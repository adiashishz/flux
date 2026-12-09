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
}

const WIDTH = 360
const HEIGHT = 440
const file = () => path.join(app.getPath("userData"), "stickies.json")

const windows = new Map<string, BrowserWindow>()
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
export function openSticky(cardId: string, options: Options, bounds?: Rectangle) {
  const existing = windows.get(cardId)
  if (existing) {
    if (existing.isMinimized()) existing.restore()
    existing.show()
    existing.focus()
    return
  }

  const remembered = bounds ?? saved.find((s) => s.cardId === cardId)?.bounds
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
  win.once("ready-to-show", () => win.show())

  const remember = () => {
    const entry = { cardId, bounds: win.getNormalBounds() }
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
  remember()
  win.loadURL(options.url)
  options.onChange()
}

export function closeSticky(cardId: string) {
  windows.get(cardId)?.close()
}

/** Reopen the notes that were stuck when Flux last quit. */
export function restoreStickies(options: (cardId: string) => Options) {
  for (const { cardId, bounds } of read()) openSticky(cardId, options(cardId), bounds)
}
