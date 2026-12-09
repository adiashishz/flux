import { useSearchParams } from "react-router-dom"
import { Info, Keyboard, Mic, Plug, SlidersHorizontal, Sparkles } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAiStatus } from "@/hooks/queries/useAiStatus"
import { useConnector, useSetConnectorOn } from "@/hooks/queries/useConnector"
import { useDesktopAiSettings, useDesktopAutostart, useDesktopInfo, useSetDesktopAutostart } from "@/hooks/queries/useDesktop"
import { useHealth } from "@/hooks/queries/useHealth"
import { usePageTitle } from "@/hooks/usePageTitle"
import * as desktopApi from "@/services/desktopApi"
import { useUIStore } from "@/store/ui"
import { useDownloadVoiceModel, useRemoveVoiceModel, useUpdateVoice, useVoice } from "@/hooks/queries/useVoice"
import { MOD_KEY } from "@/utils/platform"
import { cn } from "@/lib/utils"
import { AboutTab } from "./components/AboutTab"
import { AiTab } from "./components/AiTab"
import { ConnectorsTab } from "./components/ConnectorsTab"
import { GeneralTab } from "./components/GeneralTab"
import { ShortcutsTab } from "./components/ShortcutsTab"
import { VoiceTab } from "./components/VoiceTab"

const TABS = [
  { value: "general", label: "General", icon: SlidersHorizontal },
  { value: "ai", label: "AI", icon: Sparkles },
  { value: "voice", label: "Voice", icon: Mic, desktopOnly: true },
  { value: "connectors", label: "Connectors", icon: Plug, desktopOnly: true },
  { value: "shortcuts", label: "Shortcuts", icon: Keyboard },
  { value: "about", label: "About", icon: Info },
] as const

type TabValue = (typeof TABS)[number]["value"]

/**
 * Settings: General, AI, Voice, Connectors, Shortcuts and About as tabs (?tab=ai links straight to one). DATA OWNER.
 * The web app shows what it can change; the desktop app adds the AI form, dictation, the Claude Code connector,
 * start at login and its files.
 */
export function SettingsPage() {
  usePageTitle("Settings")
  const [params, setParams] = useSearchParams()
  const desktop = desktopApi.isDesktop()
  const tabs = TABS.filter((t) => desktop || !("desktopOnly" in t))
  const tab: TabValue = tabs.find((t) => t.value === params.get("tab"))?.value ?? "general"
  const sidebarOpen = useUIStore((s) => s.sidebarOpen)
  const theme = useUIStore((s) => s.theme)
  const setTheme = useUIStore((s) => s.setTheme)

  const info = useDesktopInfo(desktop)
  const aiSettings = useDesktopAiSettings(desktop)
  const autostart = useDesktopAutostart(desktop)
  const setAutostart = useSetDesktopAutostart()
  const status = useAiStatus(true)
  const health = useHealth(!desktop)
  const connector = useConnector(desktop)
  const setConnectorOn = useSetConnectorOn()
  const voice = useVoice(desktop && tab === "voice")
  const updateVoice = useUpdateVoice()
  const downloadVoiceModel = useDownloadVoiceModel()
  const removeVoiceModel = useRemoveVoiceModel()
  const version = desktop ? info.data?.version : health.data?.version

  function changeTab(value: unknown) {
    setParams(value === "general" ? {} : { tab: String(value) }, { replace: true })
  }

  return (
    <div className="h-full overflow-y-auto bg-bg">
      <div className={cn("mx-auto flex w-full max-w-[920px] flex-col gap-7 pt-12 pb-16", sidebarOpen ? "px-10" : "px-16")}>
        <header className="flex flex-col gap-1.5">
          <h1 className="text-[34px] leading-[1.15] font-[650] tracking-[-0.028em] text-text">Settings</h1>
          <p className="text-[15px] text-text-2">
            Appearance, AI and shortcuts. Open them from anywhere with {MOD_KEY.trim()} ,
          </p>
        </header>

        <Tabs
          orientation="vertical"
          value={tab}
          onValueChange={changeTab}
          className="flex min-h-[600px] gap-0 overflow-hidden rounded-2xl border border-border bg-surface"
        >
          <div className="flex w-[176px] shrink-0 flex-col border-r border-border bg-sidebar px-2.5 pt-4 pb-4">
            <TabsList aria-label="Settings sections">
              {tabs.map(({ value, label, icon: Icon }) => (
                <TabsTrigger key={value} value={value}>
                  <Icon size={15} strokeWidth={1.8} aria-hidden="true" />
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
            <span className="mt-auto px-2.5 text-[12px] text-text-3">{version && `Flux ${version}`}</span>
          </div>

          <TabsContent value="general">
            <GeneralTab
              theme={theme}
              onTheme={setTheme}
              version={version}
              desktop={
                desktop
                  ? {
                      info: info.data,
                      autostart: autostart.data,
                      autostartPending: setAutostart.isPending,
                      onAutostart: (enabled) => setAutostart.mutate(enabled),
                      onOpenData: () => desktopApi.openDataFolder(),
                    }
                  : null
              }
            />
          </TabsContent>
          {/* Kept mounted, so unsaved AI changes survive a look at another tab. */}
          <TabsContent value="ai" keepMounted>
            {desktop && !(aiSettings.data && info.data) ? (
              <p className="px-6 pt-5 text-[13.5px] text-text-2">
                {aiSettings.isError ? "Couldn't load the AI settings." : "Loading…"}
              </p>
            ) : (
              <AiTab
                status={status.data}
                desktop={desktop && aiSettings.data && info.data ? { saved: aiSettings.data, info: info.data } : null}
              />
            )}
          </TabsContent>
          {desktop && (
            <TabsContent value="voice">
              <VoiceTab
                voice={voice.data}
                failed={voice.isError}
                onChoose={(model) => updateVoice.mutate({ model })}
                onDownload={(model) => {
                  downloadVoiceModel.mutate(model)
                  // Downloading the only model you'll have: use it.
                  if (!voice.data?.models.find((m) => m.id === voice.data?.model)?.ready) updateVoice.mutate({ model })
                }}
                onRemove={(model) => removeVoiceModel.mutate(model)}
                removing={removeVoiceModel.isPending}
                onExtraTerms={(extra_terms) => updateVoice.mutate({ extra_terms })}
              />
            </TabsContent>
          )}
          {desktop && (
            <TabsContent value="connectors">
              <ConnectorsTab
                connector={connector.data}
                failed={connector.isError}
                dataDir={info.data?.dataDir}
                switching={setConnectorOn.isPending}
                onSwitch={(on) => setConnectorOn.mutate(on)}
              />
            </TabsContent>
          )}
          <TabsContent value="shortcuts">
            <ShortcutsTab />
          </TabsContent>
          <TabsContent value="about">
            <AboutTab
              version={version}
              desktop={
                desktop && info.data
                  ? { info: info.data, onOpenData: () => desktopApi.openDataFolder(), onOpenLogs: () => desktopApi.openLogsFolder() }
                  : null
              }
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
