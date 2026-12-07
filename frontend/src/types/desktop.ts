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

export interface FluxDesktopBridge {
  getInfo(): Promise<DesktopInfo>
  getAiSettings(): Promise<DesktopAiSettings>
  saveAiSettings(update: DesktopAiSettingsUpdate): Promise<DesktopAiSettings>
  openDataFolder(): Promise<string>
}

declare global {
  interface Window {
    fluxDesktop?: FluxDesktopBridge
  }
}
