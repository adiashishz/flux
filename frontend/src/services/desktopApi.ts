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

// Sticky notes

export const getStickies = () => bridge().getStickies()

export const stickNote = (cardId: string) => bridge().stickNote(cardId)

export const unstickNote = (cardId: string) => bridge().unstickNote(cardId)

export const getStickyWorkspaces = () => bridge().getStickyWorkspaces()

export const setStickyWorkspaces = (on: boolean) => bridge().setStickyWorkspaces(on)

export const openInMain = (cardId: string) => bridge().openInMain(cardId)

export const takePendingOpen = () => bridge().takePendingOpen()

export const cardSaved = (cardId: string) => bridge().cardSaved(cardId)

export const onStickiesChanged = (callback: (ids: string[]) => void) => bridge().onStickiesChanged(callback)

export const onCardSaved = (callback: (cardId: string) => void) => bridge().onCardSaved(callback)

export const onOpenCard = (callback: (cardId: string) => void) => bridge().onOpenCard(callback)
