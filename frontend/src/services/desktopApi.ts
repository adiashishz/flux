import type { DesktopAiSettingsUpdate, FluxDesktopBridge } from "@/types/desktop"

/** The desktop app's settings live in the Electron shell, reached over IPC instead of HTTP. */

export const isDesktop = () => typeof window !== "undefined" && !!window.fluxDesktop

function bridge(): FluxDesktopBridge {
  if (!window.fluxDesktop) throw new Error("Only available in the desktop app.")
  return window.fluxDesktop
}

export const getInfo = () => bridge().getInfo()

export const getAiSettings = () => bridge().getAiSettings()

export const saveAiSettings = (update: DesktopAiSettingsUpdate) => bridge().saveAiSettings(update)

export const openDataFolder = () => bridge().openDataFolder()

export const openLogsFolder = () => bridge().openLogsFolder()

export const getAutostart = () => bridge().getAutostart()

export const setAutostart = (enabled: boolean) => bridge().setAutostart(enabled)
