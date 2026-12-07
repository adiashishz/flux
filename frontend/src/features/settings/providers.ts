import type { AiProvider } from "@/types/desktop"

export interface ProviderOption {
  value: AiProvider
  label: string
  needsKey: boolean
  /** Set for providers that run at a URL you choose; the value is the default. */
  baseUrl?: string
  /** Model field placeholder. */
  model?: string
}

/** The vendors in backend/apps/ai/services/providers/presets.py, as the desktop Settings offer them. */
export const PROVIDERS: ProviderOption[] = [
  { value: "anthropic", label: "Anthropic", needsKey: true, model: "claude-sonnet-5-5 (default)" },
  { value: "gemini", label: "Google Gemini", needsKey: true },
  { value: "groq", label: "Groq", needsKey: true },
  { value: "openrouter", label: "OpenRouter", needsKey: true },
  { value: "mistral", label: "Mistral", needsKey: true },
  { value: "ollama", label: "Ollama (on this computer)", needsKey: false, baseUrl: "http://localhost:11434/v1" },
  { value: "openai_compatible", label: "OpenAI-compatible server", needsKey: false, baseUrl: "" },
]

export function providerOption(value: string): ProviderOption {
  return PROVIDERS.find((p) => p.value === value) ?? PROVIDERS[0]
}

export function providerLabel(value: string): string {
  return PROVIDERS.find((p) => p.value === value)?.label ?? value
}
