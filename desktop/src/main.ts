import path from "node:path"
import fs from "node:fs"
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, session, shell } from "electron"
import { Backend, BackendError, ORIGIN } from "./backend"
import { getAutostart, MINIMIZED_FLAG, setAutostart } from "./autostart"
import { closeSticky, openSticky, restoreStickies, setStickyWorkspaces, stickyWorkspaces, stuckIds } from "./stickies"
import {
  aiEnvironment,
  getAiSettings,
  getWindowBounds,
  keyringAvailable,
  saveAiSettings,
  saveWindowBounds,
  type AiSettingsUpdate,
} from "./settings"

app.setName("Flux")

/**
 * Sticky notes stay on top of other windows, which GNOME on Wayland doesn't allow apps to ask for: under
 * XWayland it works. Chromium picks the display backend once, at launch, so restart once with the flag
 * (before any window exists). FLUX_NATIVE_WAYLAND=1 keeps native Wayland, and stickies act like normal windows.
 */
const relaunching =
  process.platform === "linux" &&
  process.env.XDG_SESSION_TYPE === "wayland" &&
  !process.env.FLUX_NATIVE_WAYLAND &&
  !process.argv.some((arg) => arg.startsWith("--ozone-platform"))
if (relaunching) {
  app.relaunch({ args: [...process.argv.slice(1), "--ozone-platform=x11"] })
  app.exit(0)
}

/**
 * ~/.local/share/flux on Linux: the database, embedding model, backups and logs. `make desktop-dev` (not
 * packaged) uses ~/.local/share/flux-dev instead, so development and its demo data never touch the installed
 * app's notes. FLUX_DATA_DIR overrides both.
 */
function dataDirectory() {
  if (process.env.FLUX_DATA_DIR) return process.env.FLUX_DATA_DIR
  const base = process.env.XDG_DATA_HOME || path.join(app.getPath("home"), ".local", "share")
  return path.join(base, app.isPackaged ? "flux" : "flux-dev")
}

const dataDir = dataDirectory()
const backend = new Backend(dataDir, aiEnvironment)
let window: BrowserWindow | null = null
let quitting = false
let backendReady = false
/** A card a sticky asked to open while the main window was closed; the new window picks it up. */
let pendingOpen: string | null = null

const CARD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ICON = path.join(__dirname, "..", "resources", "icon.png")
const PRELOAD = path.join(__dirname, "preload.js")

if (relaunching) {
  // Exiting: the relaunched process does the work.
} else if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on("second-instance", () => showMainWindow())
  app.whenReady().then(launch)
}

/** Bring the main window forward, opening it again if it was closed while stickies stayed up. */
function showMainWindow() {
  if (!window) {
    if (!backendReady) return
    window = createWindow()
    window.loadURL(`${ORIGIN}/`)
  }
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

function stickyOptions(cardId: string) {
  return {
    url: `${ORIGIN}/sticky/${cardId}`,
    preload: PRELOAD,
    icon: ICON,
    guard: guardNavigation,
    onChange: () => window?.webContents.send("flux:stickies-changed", stuckIds()),
    isQuitting: () => quitting,
  }
}

function loadingPage(message: string) {
  const dark = nativeTheme.shouldUseDarkColors
  const html = `<!doctype html><meta charset="utf-8"><title>Flux</title>
<body style="margin:0;height:100vh;display:grid;place-items:center;font:500 14px system-ui,sans-serif;
background:${dark ? "#191918" : "#FBFBFA"};color:${dark ? "#A8A7A2" : "#73726E"}">${message}</body>`
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
}

function createWindow() {
  const bounds = getWindowBounds()
  const win = new BrowserWindow({
    ...bounds,
    minWidth: 900,
    minHeight: 600,
    title: "Flux",
    icon: ICON,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#191918" : "#FBFBFA",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  })
  if (bounds.maximized) win.maximize()
  // Started at login (Settings → General → Start when I log in): wait in the taskbar.
  const minimized = process.argv.includes(MINIMIZED_FLAG)
  win.once("ready-to-show", () => (minimized ? win.showInactive() : win.show()))
  if (minimized) win.once("show", () => win.minimize())

  guardNavigation(win)

  win.on("close", () => {
    const { x, y, width, height } = win.getNormalBounds()
    saveWindowBounds({ x, y, width, height, maximized: win.isMaximized() })
  })
  win.on("closed", () => {
    window = null
  })
  return win
}

/** Links to anything but Flux itself open in the browser. Shared by the main window and the stickies. */
function guardNavigation(win: BrowserWindow) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url)
    return { action: "deny" }
  })
  win.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(ORIGIN)) {
      event.preventDefault()
      if (/^https?:/.test(url)) shell.openExternal(url)
    }
  })
}

/** No File or Edit menu (the app has its own shortcuts); zoom, full screen and dev tools stay on their keys. */
function setMenu() {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "View",
        submenu: [
          { role: "resetZoom" },
          { role: "zoomIn" },
          { role: "zoomOut" },
          { type: "separator" },
          { role: "togglefullscreen" },
          { role: "toggleDevTools" },
        ],
      },
    ])
  )
}

function registerIpc() {
  ipcMain.handle("flux:info", () => ({ version: app.getVersion(), dataDir, keyring: keyringAvailable() }))
  ipcMain.handle("flux:get-ai", () => getAiSettings())
  ipcMain.handle("flux:save-ai", async (_event, update: AiSettingsUpdate) => {
    saveAiSettings(update)
    // The backend reads AI settings at start, so restart it; the window stays as it is.
    await backend.restart()
    return getAiSettings()
  })
  ipcMain.handle("flux:open-data", () => shell.openPath(dataDir))
  ipcMain.handle("flux:open-logs", () => {
    const logs = path.join(dataDir, "logs")
    fs.mkdirSync(logs, { recursive: true })
    return shell.openPath(logs)
  })
  ipcMain.handle("flux:get-autostart", () => getAutostart())
  ipcMain.handle("flux:set-autostart", (_event, enabled: boolean) => setAutostart(enabled === true))

  // Sticky notes (stickies.ts).
  ipcMain.handle("flux:sticky-list", () => stuckIds())
  ipcMain.handle("flux:sticky-open", (_event, cardId: unknown) => {
    if (typeof cardId === "string" && CARD_ID.test(cardId)) openSticky(cardId, stickyOptions(cardId))
  })
  ipcMain.handle("flux:sticky-close", (_event, cardId: unknown) => {
    if (typeof cardId === "string") closeSticky(cardId)
  })
  // A sticky's "show on every workspace" switch; it only ever changes its own window.
  ipcMain.handle("flux:sticky-workspaces", (event) => stickyWorkspaces(BrowserWindow.fromWebContents(event.sender)))
  ipcMain.handle("flux:sticky-set-workspaces", (event, on: unknown) =>
    setStickyWorkspaces(BrowserWindow.fromWebContents(event.sender), on === true)
  )
  // A sticky saved its note: the other windows refresh what they show of it.
  ipcMain.on("flux:card-saved", (event, cardId: unknown) => {
    if (typeof cardId !== "string") return
    for (const win of BrowserWindow.getAllWindows()) {
      if (win.webContents !== event.sender) win.webContents.send("flux:card-saved", cardId)
    }
  })
  // "Open in Flux" from a sticky: show the card in the main window.
  ipcMain.handle("flux:open-in-main", (_event, cardId: unknown) => {
    if (typeof cardId !== "string" || !CARD_ID.test(cardId)) return
    const reopening = !window
    if (reopening) pendingOpen = cardId
    showMainWindow()
    if (!reopening) window?.webContents.send("flux:open-card", cardId)
  })
  ipcMain.handle("flux:take-pending-open", () => {
    const cardId = pendingOpen
    pendingOpen = null
    return cardId
  })
}

async function launch() {
  fs.mkdirSync(dataDir, { recursive: true })
  setMenu()
  registerIpc()

  // Every request the window makes to the backend carries this launch's token; nothing else has it. The
  // WebSocket handshake too (live dictation): its URL is ws://, which the http:// pattern doesn't match.
  const socketOrigin = ORIGIN.replace(/^http/, "ws")
  const backendUrls = [`${ORIGIN}/*`, `${socketOrigin}/*`]
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: backendUrls }, (details, callback) => {
    callback({ requestHeaders: { ...details.requestHeaders, "X-Flux-Token": backend.token } })
  })

  // Electron grants every permission unless told otherwise. Flux's own pages keep what they had; the
  // microphone (dictation) is audio only, and nothing else gets anything.
  const ours = (url: string) => url.startsWith(`${ORIGIN}/`) || url === ORIGIN
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) => {
    if (!ours(details.requestingUrl ?? contents.getURL())) return callback(false)
    if (permission === "media") {
      const types = "mediaTypes" in details ? (details.mediaTypes ?? []) : []
      return callback(types.length > 0 && types.every((type) => type === "audio"))
    }
    callback(true)
  })
  session.defaultSession.setPermissionCheckHandler((_contents, permission, origin, details) => {
    if (!ours(origin)) return false
    return permission !== "media" || !("mediaType" in details) || details.mediaType !== "video"
  })

  window = createWindow()
  window.loadURL(loadingPage("Starting Flux…"))
  try {
    await backend.start()
  } catch (error) {
    const message = error instanceof BackendError ? error.message : String(error)
    dialog.showErrorBox("Flux couldn't start", message)
    await backend.stop()
    app.exit(1)
    return
  }
  backendReady = true
  window?.loadURL(`${ORIGIN}/`)
  restoreStickies(stickyOptions)
}

app.on("window-all-closed", () => app.quit())

app.on("before-quit", (event) => {
  if (quitting) return
  event.preventDefault()
  quitting = true
  backend.stop().finally(() => app.quit())
})
