import { useState } from "react"
import { Folder } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { FluxMark } from "@/components/layout/FluxMark"
import { cn } from "@/lib/utils"
import type { ThemePreference } from "@/store/ui"
import type { DesktopAutostart, DesktopInfo } from "@/types/desktop"
import { readStartPage, writeStartPage, type StartPage } from "../startPage"
import { GroupLabel, PathRow, Row, RowGroup, SegmentedControl, SettingsSection, smallButtonClass } from "./SettingsParts"

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
]

interface GeneralTabProps {
  theme: ThemePreference
  onTheme: (theme: ThemePreference) => void
  version: string | undefined
  /** Desktop app only. */
  desktop: {
    info: DesktopInfo | undefined
    autostart: DesktopAutostart | undefined
    autostartPending: boolean
    onAutostart: (enabled: boolean) => void
    onOpenData: () => void
  } | null
}

/** Applies as you go: nothing here needs a Save. */
export function GeneralTab({ theme, onTheme, version, desktop }: GeneralTabProps) {
  const [startPage, setStartPage] = useState<StartPage>(readStartPage)

  function changeStartPage(page: StartPage) {
    setStartPage(page)
    writeStartPage(page)
  }

  return (
    <SettingsSection
      title="General"
      footer={
        <>
          <FluxMark size={22} />
          <span className="flex-1 text-[12.5px] text-text-2">{version ? `Flux ${version}` : "Flux"}</span>
        </>
      }
    >
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2.5">
          <GroupLabel>Appearance</GroupLabel>
        </legend>
        <div className="grid grid-cols-3 gap-2.5">
          {THEMES.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={theme === t.value}
              onClick={() => onTheme(t.value)}
              className="group flex flex-col gap-2 rounded-[10px] text-left outline-none"
            >
              <ThemePreview theme={t.value} selected={theme === t.value} />
              <span className={cn("text-[13px] text-text", theme === t.value && "font-semibold")}>{t.label}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <RowGroup>
        <Row
          title="Open Flux to"
          description="What you see when the app starts"
          control={
            <SegmentedControl
              label="Open Flux to"
              value={startPage}
              onChange={changeStartPage}
              options={[
                { value: "home", label: "Home" },
                { value: "last-board", label: "Last board" },
              ]}
            />
          }
        />
        {desktop && (
          <Row
            title="Start when I log in"
            htmlFor="settings-autostart"
            description={
              desktop.autostart && !desktop.autostart.available
                ? "Only in the installed app"
                : "Opens minimized when you log in"
            }
            control={
              <Switch
                id="settings-autostart"
                checked={desktop.autostart?.enabled ?? false}
                disabled={!desktop.autostart?.available || desktop.autostartPending}
                onCheckedChange={(checked) => desktop.onAutostart(checked)}
              />
            }
          />
        )}
      </RowGroup>

      {desktop?.info && (
        <div className="flex flex-col gap-2">
          <GroupLabel>Your data</GroupLabel>
          <PathRow icon={<Folder />} path={desktop.info.dataDir}>
            <button type="button" onClick={desktop.onOpenData} className={smallButtonClass}>
              Open folder
            </button>
          </PathRow>
          <span className="text-[12.5px] text-text-3">Boards, cards and notes live here, in one SQLite file.</span>
        </div>
      )}
    </SettingsSection>
  )
}

/** A tiny drawing of the app in that theme: sidebar and two cards. */
function ThemePreview({ theme, selected }: { theme: ThemePreference; selected: boolean }) {
  const part = (side: "light" | "dark", piece: "bg" | "side" | "card" | "line") => `var(--preview-${side}-${piece})`
  const cardSide = theme === "dark" ? "dark" : "light"
  const background =
    theme === "system"
      ? `linear-gradient(90deg, ${part("light", "bg")} 50%, ${part("dark", "bg")} 50%)`
      : part(cardSide, "bg")
  const card = { background: part(cardSide, "card"), borderColor: part(cardSide, "line") }
  return (
    <span
      aria-hidden="true"
      style={{ background }}
      className={cn(
        "relative block h-[72px] overflow-hidden rounded-[10px] border border-border transition-shadow group-focus-visible:ring-2 group-focus-visible:ring-brand/40",
        selected && "ring-2 ring-brand ring-offset-2 ring-offset-surface group-focus-visible:ring-brand",
      )}
    >
      <span className="absolute inset-y-0 left-0 w-[30%]" style={{ background: part(cardSide, "side") }} />
      <span className="absolute top-3.5 left-[38%] h-[22px] w-[26%] rounded border" style={card} />
      <span className="absolute top-3.5 left-[68%] h-[34px] w-[26%] rounded border" style={card} />
    </span>
  )
}
