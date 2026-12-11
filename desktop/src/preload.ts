import { contextBridge, ipcRenderer } from "electron"

// The window's only door into the desktop shell; see frontend/src/services/desktopApi.ts.
contextBridge.exposeInMainWorld("fluxDesktop", {
  getInfo: () => ipcRenderer.invoke("flux:info"),
  getAiSettings: () => ipcRenderer.invoke("flux:get-ai"),
  saveAiSettings: (update: unknown) => ipcRenderer.invoke("flux:save-ai", update),
  openDataFolder: () => ipcRenderer.invoke("flux:open-data"),
  openLogsFolder: () => ipcRenderer.invoke("flux:open-logs"),
  getAutostart: () => ipcRenderer.invoke("flux:get-autostart"),
  setAutostart: (enabled: boolean) => ipcRenderer.invoke("flux:set-autostart", enabled),
  // Sticky notes
  getStickies: () => ipcRenderer.invoke("flux:sticky-list"),
  stickNote: (cardId: string) => ipcRenderer.invoke("flux:sticky-open", cardId),
  unstickNote: (cardId: string) => ipcRenderer.invoke("flux:sticky-close", cardId),
  getStickyWorkspaces: () => ipcRenderer.invoke("flux:sticky-workspaces"),
  setStickyWorkspaces: (on: boolean) => ipcRenderer.invoke("flux:sticky-set-workspaces", on),
  openInMain: (cardId: string) => ipcRenderer.invoke("flux:open-in-main", cardId),
  takePendingOpen: () => ipcRenderer.invoke("flux:take-pending-open"),
  cardSaved: (cardId: string) => ipcRenderer.send("flux:card-saved", cardId),
  onStickiesChanged: (callback: (ids: string[]) => void) => listen("flux:stickies-changed", callback),
  onCardSaved: (callback: (cardId: string) => void) => listen("flux:card-saved", callback),
  onOpenCard: (callback: (cardId: string) => void) => listen("flux:open-card", callback),
})

/** Subscribe to a message from the shell; returns the unsubscribe function. */
function listen<T>(channel: string, callback: (value: T) => void) {
  const handler = (_event: Electron.IpcRendererEvent, value: T) => callback(value)
  ipcRenderer.on(channel, handler)
  return () => {
    ipcRenderer.removeListener(channel, handler)
  }
}
