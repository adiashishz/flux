/** The Electron shell's bridge (desktop/src/preload.ts). Only present in the desktop app. */

export type AiProvider = "anthropic" | "gemini" | "groq" | "openrouter" | "mistral" | "ollama" | "openai_compatible"

export interface DesktopInfo {
  version: string
  dataDir: string
  /** False when there's no system keyring, so the API key is only lightly protected. */
  keyring: boolean
}

export interface DesktopAiSettings {
  enabled: boolean
  provider: AiProvider
  model: string
  baseUrl: string
  hasKey: boolean
}

export interface DesktopAiSettingsUpdate extends Omit<DesktopAiSettings, "hasKey"> {
  /** A new key, null to remove the saved one, or left out to keep it. */
  apiKey?: string | null
}

export interface DesktopAutostart {
  enabled: boolean
  /** Only the installed app can start at login (a dev run has no stable command to start). */
  available: boolean
}

export interface StickyWorkspaces {
  supported: boolean
  allWorkspaces: boolean
}

export interface FluxDesktopBridge {
  getInfo(): Promise<DesktopInfo>
  getAiSettings(): Promise<DesktopAiSettings>
  saveAiSettings(update: DesktopAiSettingsUpdate): Promise<DesktopAiSettings>
  openDataFolder(): Promise<string>
  openLogsFolder(): Promise<string>
  getAutostart(): Promise<DesktopAutostart>
  setAutostart(enabled: boolean): Promise<DesktopAutostart>
  // Sticky notes: a note in a small window that stays on top of other apps (desktop/src/stickies.ts).
  /** Ids of the cards stuck right now */
  getStickies(): Promise<string[]>
  /** Stick a note, or bring its sticky forward if it already is */
  stickNote(cardId: string): Promise<void>
  unstickNote(cardId: string): Promise<void>
  /** From a sticky: whether it can be shown on every workspace (X11, macOS) and whether it is (null elsewhere) */
  getStickyWorkspaces(): Promise<StickyWorkspaces | null>
  /** From a sticky: show it on every workspace, or only on the current one; returns the new state */
  setStickyWorkspaces(on: boolean): Promise<boolean>
  /** From a sticky: show the card in the main window (reopening it if it was closed) */
  openInMain(cardId: string): Promise<void>
  /** The card a sticky asked to open while the main window was closed, once */
  takePendingOpen(): Promise<string | null>
  /** From a sticky: its note was saved, so other windows should refresh it */
  cardSaved(cardId: string): void
  /** Each returns an unsubscribe function */
  onStickiesChanged(callback: (ids: string[]) => void): () => void
  onCardSaved(callback: (cardId: string) => void): () => void
  onOpenCard(callback: (cardId: string) => void): () => void
}

declare global {
  interface Window {
    fluxDesktop?: FluxDesktopBridge
  }
}
