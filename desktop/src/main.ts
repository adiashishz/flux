import path from "node:path"
import fs from "node:fs"
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, session, shell } from "electron"
import { Backend, BackendError, ORIGIN } from "./backend"
import { getAutostart, MINIMIZED_FLAG, setAutostart } from "./autostart"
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

/** ~/.local/share/flux on Linux: the database, embedding model, backups and logs. */
function dataDirectory() {
  const base = process.env.XDG_DATA_HOME || path.join(app.getPath("home"), ".local", "share")
  return path.join(base, "flux")
}

const dataDir = dataDirectory()
const backend = new Backend(dataDir, aiEnvironment)
let window: BrowserWindow | null = null
let quitting = false

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on("second-instance", () => {
    if (!window) return
    if (window.isMinimized()) window.restore()
    window.focus()
  })
  app.whenReady().then(launch)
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
    icon: path.join(__dirname, "..", "resources", "icon.png"),
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#191918" : "#FBFBFA",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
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

  // Links to anything but Flux itself open in the browser.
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

  win.on("close", () => {
    const { x, y, width, height } = win.getNormalBounds()
    saveWindowBounds({ x, y, width, height, maximized: win.isMaximized() })
  })
  win.on("closed", () => {
    window = null
  })
  return win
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
}

async function launch() {
  fs.mkdirSync(dataDir, { recursive: true })
  setMenu()
  registerIpc()

  // Every request the window makes to the backend carries this launch's token; nothing else has it.
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: [`${ORIGIN}/*`] }, (details, callback) => {
    callback({ requestHeaders: { ...details.requestHeaders, "X-Flux-Token": backend.token } })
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
  window?.loadURL(`${ORIGIN}/`)
}

app.on("window-all-closed", () => app.quit())

app.on("before-quit", (event) => {
  if (quitting) return
  event.preventDefault()
  quitting = true
  backend.stop().finally(() => app.quit())
})
