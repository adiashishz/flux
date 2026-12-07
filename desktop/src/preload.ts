import { contextBridge, ipcRenderer } from "electron"

// The window's only door into the desktop shell; see frontend/src/services/desktopApi.ts.
contextBridge.exposeInMainWorld("fluxDesktop", {
  getInfo: () => ipcRenderer.invoke("flux:info"),
  getAiSettings: () => ipcRenderer.invoke("flux:get-ai"),
  saveAiSettings: (update: unknown) => ipcRenderer.invoke("flux:save-ai", update),
  openDataFolder: () => ipcRenderer.invoke("flux:open-data"),
})
