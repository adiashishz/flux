import { app, safeStorage } from "electron"
import fs from "node:fs"
import path from "node:path"

export const PROVIDERS = ["anthropic", "gemini", "groq", "openrouter", "mistral", "ollama", "openai_compatible"] as const

export interface AiSettings {
  enabled: boolean
  provider: (typeof PROVIDERS)[number]
  model: string
  baseUrl: string
}

/** What the window sees: never the key itself. */
export interface AiSettingsView extends AiSettings {
  hasKey: boolean
}

/** apiKey: a new key, null to remove it, or left out to keep the saved one. */
export interface AiSettingsUpdate extends AiSettings {
  apiKey?: string | null
}

export interface Bounds {
  x?: number
  y?: number
  width: number
  height: number
  maximized?: boolean
}

interface Stored {
  ai: AiSettings
  /** The API key, encrypted with safeStorage (GNOME Keyring / KWallet through libsecret on Linux). */
  apiKey?: string
  window?: Bounds
}

const DEFAULTS: Stored = { ai: { enabled: false, provider: "anthropic", model: "", baseUrl: "" } }

const file = () => path.join(app.getPath("userData"), "settings.json")

function read(): Stored {
  try {
    const stored = JSON.parse(fs.readFileSync(file(), "utf8")) as Partial<Stored>
    return { ...DEFAULTS, ...stored, ai: { ...DEFAULTS.ai, ...stored.ai } }
  } catch {
    return structuredClone(DEFAULTS)
  }
}

function write(stored: Stored) {
  fs.mkdirSync(path.dirname(file()), { recursive: true })
  const temp = `${file()}.tmp`
  fs.writeFileSync(temp, JSON.stringify(stored, null, 2), { mode: 0o600 })
  fs.renameSync(temp, file())
}

/** False when Linux has no keyring and Electron would fall back to a fixed password. */
export function keyringAvailable() {
  if (!safeStorage.isEncryptionAvailable()) return false
  return process.platform !== "linux" || safeStorage.getSelectedStorageBackend() !== "basic_text"
}

export function getAiSettings(): AiSettingsView {
  const stored = read()
  return { ...stored.ai, hasKey: !!stored.apiKey }
}

export function saveAiSettings(update: AiSettingsUpdate) {
  if (!PROVIDERS.includes(update.provider)) throw new Error(`Unknown provider ${update.provider}`)
  const stored = read()
  stored.ai = {
    enabled: !!update.enabled,
    provider: update.provider,
    model: update.model.trim(),
    baseUrl: update.baseUrl.trim(),
  }
  if (update.apiKey === null || update.apiKey === "") delete stored.apiKey
  else if (typeof update.apiKey === "string") {
    if (!safeStorage.isEncryptionAvailable()) throw new Error("This system can't store secrets safely.")
    stored.apiKey = safeStorage.encryptString(update.apiKey.trim()).toString("base64")
  }
  write(stored)
}

/** The backend reads its AI settings from the environment (see backend/config/settings/desktop.py). */
export function aiEnvironment(): Record<string, string> {
  const stored = read()
  let key = ""
  if (stored.apiKey) {
    try {
      key = safeStorage.decryptString(Buffer.from(stored.apiKey, "base64"))
    } catch {
      key = "" // The keyring changed; the Settings screen will ask for the key again.
    }
  }
  return {
    AI_ENABLED: stored.ai.enabled ? "true" : "false",
    AI_PROVIDER: stored.ai.provider,
    AI_MODEL: stored.ai.model,
    AI_BASE_URL: stored.ai.baseUrl,
    AI_API_KEY: key,
  }
}

export function getWindowBounds(): Bounds {
  return read().window ?? { width: 1440, height: 900 }
}

export function saveWindowBounds(bounds: Bounds) {
  const stored = read()
  stored.window = bounds
  write(stored)
}
