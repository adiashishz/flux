import { Folder, ScrollText } from "lucide-react"
import { FluxMark } from "@/components/layout/FluxMark"
import type { DesktopInfo } from "@/types/desktop"
import { GroupLabel, PathRow, Row, RowGroup, SettingsSection, smallButtonClass } from "./SettingsParts"

const HOMEPAGE = "https://github.com/adiashishz/flux"

interface AboutTabProps {
  version: string | undefined
  desktop: { info: DesktopInfo; onOpenData: () => void; onOpenLogs: () => void } | null
}

export function AboutTab({ version, desktop }: AboutTabProps) {
  return (
    <SettingsSection title="About">
      <div className="flex items-center gap-4">
        <FluxMark size={56} />
        <div className="flex flex-col gap-0.5">
          <span className="text-[20px] font-[650] tracking-[-0.02em] text-text">Flux</span>
          <span className="text-[13.5px] text-text-2">A workspace for boards, notes and canvases.</span>
        </div>
      </div>

      <RowGroup>
        <Row title="Version" control={<span className="font-mono text-[12.5px] text-text-2">{version ?? "…"}</span>} />
        <Row title="App" control={<span className="text-[13px] text-text-2">{desktop ? "Desktop (Linux)" : "Web"}</span>} />
        <Row
          title="Search"
          description="Embeddings are made on this computer (bge-small), so search works without AI."
          control={null}
        />
        <Row
          title="Source"
          control={
            <a href={HOMEPAGE} target="_blank" rel="noreferrer" className={smallButtonClass}>
              GitHub
            </a>
          }
        />
      </RowGroup>

      {desktop && (
        <div className="flex flex-col gap-2">
          <GroupLabel>Files</GroupLabel>
          <PathRow icon={<Folder />} path={desktop.info.dataDir}>
            <button type="button" onClick={desktop.onOpenData} className={smallButtonClass}>
              Open folder
            </button>
          </PathRow>
          <PathRow icon={<ScrollText />} path={`${desktop.info.dataDir}/logs`}>
            <button type="button" onClick={desktop.onOpenLogs} className={smallButtonClass}>
              Open logs
            </button>
          </PathRow>
        </div>
      )}
    </SettingsSection>
  )
}
