import { useState } from "react"
import { useBlocker } from "react-router-dom"
import { Check, ChevronDown, Lock, TriangleAlert } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { ConfirmDeleteDialog } from "@/components/common/ConfirmDeleteDialog"
import { FieldLabel, fieldClass } from "@/components/common/dialogParts"
import { useAiCheck } from "@/hooks/queries/useAiCheck"
import { useSaveDesktopAiSettings } from "@/hooks/queries/useDesktop"
import { toast } from "@/store/toast"
import { cn } from "@/lib/utils"
import type { AiCheckRequest, AiCheckResult, AiStatus } from "@/types"
import type { AiProvider, DesktopAiSettings, DesktopInfo } from "@/types/desktop"
import { PROVIDERS, providerLabel, providerOption } from "../providers"
import { Row, RowGroup, SettingsSection, smallButtonClass } from "./SettingsParts"

const DESCRIPTION = "Ask AI, Plan my week and Diagram with AI use the model you pick here."

interface AiTabProps {
  status: AiStatus | undefined
  /** Desktop app only: the settings the Electron shell keeps. The web app reads backend/.env. */
  desktop: { saved: DesktopAiSettings; info: DesktopInfo } | null
}

export function AiTab({ status, desktop }: AiTabProps) {
  return desktop ? <DesktopAiForm saved={desktop.saved} info={desktop.info} /> : <ServerAiSettings status={status} />
}

/** "Connected · the model answered in 0.4 s", or the provider's error. */
function CheckResult({ result, error }: { result: AiCheckResult | undefined; error: Error | null }) {
  if (error) return <CheckLine ok={false} text="Couldn't run the check. Is Flux still running?" />
  if (!result) return null
  return result.ok ? (
    <CheckLine ok text={`Connected · the model answered in ${(result.latency_ms / 1000).toFixed(1)} s`} />
  ) : (
    <CheckLine ok={false} text={result.error} />
  )
}

function CheckLine({ ok, text }: { ok: boolean; text: string }) {
  return (
    <span role="status" className={cn("flex items-start gap-1.5 text-[12.5px]", ok ? "text-success" : "text-danger")}>
      {ok ? <Check size={13} strokeWidth={2.4} className="mt-0.5 shrink-0" /> : <TriangleAlert size={13} className="mt-0.5 shrink-0" />}
      <span className="min-w-0">{text}</span>
    </span>
  )
}

// ---- Web app: what the server is set to, read only ----------------------------------------------

function ServerAiSettings({ status }: { status: AiStatus | undefined }) {
  const check = useAiCheck()
  const state = !status ? "…" : !status.configured ? "Not set up" : status.enabled ? "On" : "Off"
  return (
    <SettingsSection title="AI" description={DESCRIPTION}>
      <RowGroup>
        <Row title="AI features" description={status?.problem ?? "Set with AI_ENABLED on the server"} control={<Value>{state}</Value>} />
        <Row title="Provider" control={<Value>{status ? providerLabel(status.provider) : "…"}</Value>} />
        <Row title="Model" control={<Value mono>{status?.model || "—"}</Value>} />
      </RowGroup>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => check.mutate(undefined)}
            disabled={check.isPending || !status?.configured}
            className={cn(smallButtonClass, "h-9 px-3.5 text-[13.5px]")}
          >
            {check.isPending ? "Testing…" : "Test the connection"}
          </button>
          <CheckResult result={check.data} error={check.error} />
        </div>
        <p className="text-[12.5px] leading-[1.5] text-text-3">
          The web app reads these from <code className="font-mono text-[12px]">backend/.env</code> (AI_ENABLED, AI_PROVIDER,
          AI_MODEL and the key). See docs/ai-assistant.md. The desktop app sets them here.
        </p>
      </div>
    </SettingsSection>
  )
}

function Value({ children, mono }: { children: React.ReactNode; mono?: boolean }) {
  return <span className={cn("shrink-0 text-[13px] text-text-2", mono && "font-mono text-[12.5px]")}>{children}</span>
}

// ---- Desktop app: the form -----------------------------------------------------------------------

function DesktopAiForm({ saved, info }: { saved: DesktopAiSettings; info: DesktopInfo }) {
  const [enabled, setEnabled] = useState(saved.enabled)
  const [provider, setProvider] = useState<AiProvider>(saved.provider)
  const [model, setModel] = useState(saved.model)
  const [baseUrl, setBaseUrl] = useState(saved.baseUrl)
  // undefined keeps the saved key, null removes it, a string replaces it.
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined)
  const save = useSaveDesktopAiSettings()
  const check = useAiCheck()

  const preset = providerOption(provider)
  const sentBaseUrl = preset.baseUrl === undefined ? "" : baseUrl
  const hasKey = apiKey === undefined ? saved.hasKey : !!apiKey
  const dirty =
    enabled !== saved.enabled ||
    provider !== saved.provider ||
    model !== saved.model ||
    sentBaseUrl !== saved.baseUrl ||
    apiKey !== undefined
  const missing =
    enabled &&
    ((preset.needsKey && !hasKey) ||
      (provider !== "anthropic" && !model.trim()) ||
      (provider === "openai_compatible" && !baseUrl.trim()))

  // The check's result belongs to the settings it was run with.
  const request: AiCheckRequest = {
    provider,
    model: model.trim(),
    base_url: sentBaseUrl.trim(),
    api_key: apiKey ? apiKey.trim() : undefined,
  }
  const signature = JSON.stringify(request)
  const [checked, setChecked] = useState<string | null>(null)
  const showCheck = checked === signature
  // The running backend has the saved key for the saved provider only.
  const keyForCheck = !preset.needsKey || !!apiKey || (apiKey === undefined && saved.hasKey && provider === saved.provider)

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname)

  function changeProvider(next: AiProvider) {
    setProvider(next)
    setBaseUrl(providerOption(next).baseUrl ?? "")
  }

  function reset() {
    setEnabled(saved.enabled)
    setProvider(saved.provider)
    setModel(saved.model)
    setBaseUrl(saved.baseUrl)
    setApiKey(undefined)
  }

  function runCheck() {
    setChecked(signature)
    if (keyForCheck) check.mutate(request)
    else check.reset()
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (save.isPending || missing || !dirty) return
    save.mutate(
      { enabled, provider, model: model.trim(), baseUrl: sentBaseUrl.trim(), apiKey },
      {
        onSuccess: (next) => {
          setApiKey(undefined)
          setModel(next.model)
          setBaseUrl(next.baseUrl)
          toast.success("AI settings saved")
        },
      },
    )
  }

  return (
    <form onSubmit={handleSubmit} className="h-full min-w-0">
      <SettingsSection
        title="AI"
        description={DESCRIPTION}
        footer={
          <>
            <span className="min-w-0 flex-1 truncate text-[12.5px] text-text-3" role="status">
              {save.isPending
                ? "Restarting Flux with the new settings…"
                : save.isError
                  ? <span className="text-danger">{save.error instanceof Error ? save.error.message : "Couldn't save."}</span>
                  : dirty
                    ? "Unsaved changes"
                    : ""}
            </span>
            <button
              type="button"
              onClick={reset}
              disabled={!dirty || save.isPending}
              className="h-9 rounded-[9px] px-3.5 text-[13.5px] font-medium text-text-2 transition-colors hover:bg-hover hover:text-text disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!dirty || missing || save.isPending}
              className="h-9 rounded-[9px] bg-ink px-4 text-[13.5px] font-medium text-on-ink transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {save.isPending ? "Saving…" : "Save"}
            </button>
          </>
        }
      >
        <RowGroup>
          <Row
            title="AI features"
            htmlFor="settings-ai-enabled"
            description="Off by default. Nothing leaves your computer until this is on."
            control={<Switch id="settings-ai-enabled" checked={enabled} onCheckedChange={setEnabled} />}
          />
        </RowGroup>

        <fieldset disabled={!enabled} className="flex min-w-0 flex-col gap-[18px] disabled:opacity-50">
          <label className="flex flex-col gap-[7px]">
            <FieldLabel>Provider</FieldLabel>
            <span className={cn(fieldClass, "relative flex h-[42px] items-center gap-2.5 focus-within:border-brand")}>
              <span
                aria-hidden="true"
                className="grid size-[22px] shrink-0 place-items-center rounded-md bg-hover text-[11px] font-bold text-text-2"
              >
                {preset.label[0]}
              </span>
              <select
                value={provider}
                onChange={(e) => changeProvider(e.target.value as AiProvider)}
                className="h-full min-w-0 flex-1 appearance-none bg-transparent pr-6 text-[14.5px] text-text outline-none"
              >
                {PROVIDERS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute right-3 text-text-3" />
            </span>
          </label>

          <label className="flex flex-col gap-[7px]">
            <FieldLabel optional={provider === "anthropic"}>Model</FieldLabel>
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={preset.model ?? "The model name your account can use"}
              className={cn(fieldClass, "h-[42px] text-[14.5px]")}
            />
          </label>

          {preset.baseUrl !== undefined && (
            <label className="flex flex-col gap-[7px]">
              <FieldLabel>Server URL</FieldLabel>
              <input
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="http://localhost:8000/v1"
                className={cn(fieldClass, "h-[42px] text-[14.5px]")}
              />
            </label>
          )}

          <div className="flex min-w-0 flex-col gap-[7px]">
            <label htmlFor="settings-api-key">
              <FieldLabel optional={!preset.needsKey}>API key</FieldLabel>
            </label>
            <div className="flex min-w-0 gap-2">
              <span className={cn(fieldClass, "flex h-[42px] min-w-0 flex-1 items-center gap-2.5 focus-within:border-brand")}>
                <input
                  id="settings-api-key"
                  type="password"
                  autoComplete="off"
                  value={apiKey ?? ""}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={
                    apiKey === null ? "The saved key will be removed" : saved.hasKey ? "Saved · type to replace it" : "Paste your key"
                  }
                  className="h-full min-w-0 flex-1 bg-transparent text-[14.5px] outline-none placeholder:text-text-4"
                />
                <Lock size={15} aria-hidden="true" className="shrink-0 text-text-3" />
              </span>
              <button
                type="button"
                onClick={runCheck}
                disabled={check.isPending}
                className={cn(smallButtonClass, "h-[42px] rounded-[10px] px-3.5 text-[13.5px]")}
              >
                {check.isPending ? "Testing…" : "Test"}
              </button>
            </div>
            {showCheck &&
              (keyForCheck ? (
                <CheckResult result={check.data} error={check.error} />
              ) : (
                <CheckLine ok={false} text="Enter the API key to test it." />
              ))}
            <span className="text-[12.5px] text-text-3">
              {info.keyring
                ? "Kept in your system keyring, never in the database."
                : "No system keyring found, so the key is stored with only light protection."}
              {saved.hasKey && apiKey !== null && (
                <>
                  {" "}
                  <button type="button" onClick={() => setApiKey(null)} className="text-text-2 underline-offset-2 hover:text-text hover:underline">
                    Remove the saved key
                  </button>
                </>
              )}
            </span>
          </div>
        </fieldset>
      </SettingsSection>

      <ConfirmDeleteDialog
        open={blocker.state === "blocked"}
        onOpenChange={(open) => !open && blocker.reset?.()}
        title="Discard your AI changes?"
        description="They haven't been saved."
        confirmLabel="Discard"
        onConfirm={() => blocker.proceed?.()}
      />
    </form>
  )
}
