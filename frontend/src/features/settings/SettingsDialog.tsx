import { useState } from "react"
import { FolderOpen } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { CancelButton, FieldLabel, SubmitButton, fieldClass } from "@/components/common/dialogParts"
import { useDesktopAiSettings, useDesktopInfo, useSaveDesktopAiSettings } from "@/hooks/queries/useDesktop"
import * as desktopApi from "@/services/desktopApi"
import { toast } from "@/store/toast"
import { cn } from "@/utils/cn"
import type { AiProvider, DesktopAiSettings, DesktopInfo } from "@/types/desktop"

const PROVIDERS: { value: AiProvider; label: string; needsKey: boolean; baseUrl?: string; model?: string }[] = [
  { value: "anthropic", label: "Anthropic", needsKey: true, model: "claude-sonnet-5-5 (default)" },
  { value: "gemini", label: "Google Gemini", needsKey: true },
  { value: "groq", label: "Groq", needsKey: true },
  { value: "openrouter", label: "OpenRouter", needsKey: true },
  { value: "mistral", label: "Mistral", needsKey: true },
  { value: "ollama", label: "Ollama (on this computer)", needsKey: false, baseUrl: "http://localhost:11434/v1" },
  { value: "openai_compatible", label: "OpenAI-compatible server", needsKey: false, baseUrl: "" },
]

interface SettingsDialogProps {
  open: boolean
  onClose: () => void
}

/** Desktop app only: the AI provider and key (kept by the Electron shell, the key in the system keyring). */
export function SettingsDialog({ open, onClose }: SettingsDialogProps) {
  const settings = useDesktopAiSettings(open)
  const info = useDesktopInfo(open)
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-[480px]">
        {settings.data && info.data ? (
          // Mounted per opening, so the fields start from what's saved.
          <SettingsForm saved={settings.data} info={info.data} onClose={onClose} />
        ) : (
          <DialogHeader>
            <DialogTitle>Settings</DialogTitle>
            <DialogDescription>{settings.isError ? "Couldn't load the settings." : "Loading…"}</DialogDescription>
          </DialogHeader>
        )}
      </DialogContent>
    </Dialog>
  )
}

function SettingsForm({ saved, info, onClose }: { saved: DesktopAiSettings; info: DesktopInfo; onClose: () => void }) {
  const [enabled, setEnabled] = useState(saved.enabled)
  const [provider, setProvider] = useState<AiProvider>(saved.provider)
  const [model, setModel] = useState(saved.model)
  const [baseUrl, setBaseUrl] = useState(saved.baseUrl)
  // undefined keeps the saved key, null removes it, a string replaces it.
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined)
  const save = useSaveDesktopAiSettings()

  const preset = PROVIDERS.find((p) => p.value === provider) ?? PROVIDERS[0]
  const hasKey = apiKey === undefined ? saved.hasKey : !!apiKey
  const missing =
    enabled &&
    ((preset.needsKey && !hasKey) ||
      (provider !== "anthropic" && !model.trim()) ||
      (provider === "openai_compatible" && !baseUrl.trim()))

  function changeProvider(next: AiProvider) {
    setProvider(next)
    const nextPreset = PROVIDERS.find((p) => p.value === next)
    setBaseUrl(nextPreset?.baseUrl ?? "")
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (save.isPending || missing) return
    save.mutate(
      { enabled, provider, model, baseUrl: preset.baseUrl === undefined ? "" : baseUrl, apiKey },
      {
        onSuccess: () => {
          onClose()
          toast.success("Settings saved")
        },
      },
    )
  }

  return (
    <form onSubmit={handleSubmit} className="flex min-w-0 flex-col gap-[18px]">
      <DialogHeader>
        <DialogTitle>Settings</DialogTitle>
        <DialogDescription>Ask AI, Plan my week and Diagram with AI use the model you pick here.</DialogDescription>
      </DialogHeader>

      <label className="flex items-center gap-2.5 text-[14px] text-text">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="size-4 accent-[var(--color-brand)]"
        />
        Turn on the AI features
      </label>

      <fieldset disabled={!enabled} className="flex min-w-0 flex-col gap-[18px] disabled:opacity-50">
        <label className="flex flex-col gap-[7px]">
          <FieldLabel>Provider</FieldLabel>
          <select
            value={provider}
            onChange={(e) => changeProvider(e.target.value as AiProvider)}
            className={cn(fieldClass, "h-[42px]")}
          >
            {PROVIDERS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-[7px]">
          <FieldLabel optional={provider === "anthropic"}>Model</FieldLabel>
          <input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder={preset.model ?? "The model name your account can use"}
            className={cn(fieldClass, "h-[42px]")}
          />
        </label>

        {preset.baseUrl !== undefined && (
          <label className="flex flex-col gap-[7px]">
            <FieldLabel>Server URL</FieldLabel>
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="http://localhost:8000/v1"
              className={cn(fieldClass, "h-[42px]")}
            />
          </label>
        )}

        <div className="flex flex-col gap-[7px]">
          <label htmlFor="settings-api-key">
            <FieldLabel optional={!preset.needsKey}>API key</FieldLabel>
          </label>
          <div className="flex items-center gap-2">
            <input
              id="settings-api-key"
              type="password"
              autoComplete="off"
              value={apiKey ?? ""}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={saved.hasKey && apiKey === undefined ? "Saved · type to replace it" : "Paste your key"}
              className={cn(fieldClass, "h-[42px]")}
            />
            {saved.hasKey && apiKey !== null && (
              <button
                type="button"
                onClick={() => setApiKey(null)}
                className="h-9 shrink-0 rounded-[9px] px-3 text-[13px] text-text-2 hover:bg-hover hover:text-text"
              >
                Remove
              </button>
            )}
          </div>
          <p className="text-[12.5px] text-text-3">
            {apiKey === null
              ? "The saved key will be removed."
              : info.keyring
                ? "Kept in your system keyring, never in the database."
                : "No system keyring found, so the key is stored with only light protection."}
          </p>
        </div>
      </fieldset>

      <div className="flex min-w-0 items-center gap-2 rounded-[10px] bg-hover px-3 py-2.5 text-[12.5px] text-text-2">
        <span className="min-w-0 flex-1 truncate" title={info.dataDir}>
          Your data: <span className="font-mono text-[12px]">{info.dataDir}</span>
        </span>
        <button
          type="button"
          onClick={() => desktopApi.openDataFolder()}
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-text-2 hover:bg-active hover:text-text"
        >
          <FolderOpen size={14} aria-hidden="true" /> Open
        </button>
      </div>

      {save.isError && (
        <p role="alert" className="text-[13px] text-danger">
          {save.error instanceof Error ? save.error.message : "Couldn't save the settings."}
        </p>
      )}

      <DialogFooter className="items-center">
        <span className="mr-auto text-[12px] text-text-3">Flux {info.version}</span>
        <CancelButton />
        <SubmitButton disabled={save.isPending || missing}>{save.isPending ? "Restarting…" : "Save"}</SubmitButton>
      </DialogFooter>
    </form>
  )
}
