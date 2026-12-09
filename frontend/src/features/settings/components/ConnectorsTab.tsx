import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/store/toast"
import relativeTime from "@/utils/relativeTime"
import type { ConnectorInfo } from "@/types"
import { GroupLabel, Row, RowGroup, SettingsSection, smallButtonClass } from "./SettingsParts"

const DESCRIPTION =
  "Let Claude Code read and write your boards and notes. It talks to Flux on this computer, so nothing goes anywhere else, and it can't delete anything."

interface ConnectorsTabProps {
  connector: ConnectorInfo | undefined
  failed: boolean
  /** Where the key file lives, for the "new key" note. */
  dataDir: string | undefined
  switching: boolean
  onSwitch: (on: boolean) => void
}

/** Desktop app only: the MCP server at 127.0.0.1/mcp and the command that adds it to Claude Code. */
export function ConnectorsTab({ connector, failed, dataDir, switching, onSwitch }: ConnectorsTabProps) {
  if (!connector) {
    return (
      <SettingsSection title="Connectors" description={DESCRIPTION}>
        <p className="text-[13.5px] text-text-2">{failed ? "Couldn't load the connector." : "Loading…"}</p>
      </SettingsSection>
    )
  }
  if (!connector.enabled || !connector.command) {
    return (
      <SettingsSection title="Connectors" description={DESCRIPTION}>
        <p className="text-[13.5px] text-text-2">The connector is part of the desktop app.</p>
      </SettingsSection>
    )
  }

  return (
    <SettingsSection title="Connectors" description={DESCRIPTION}>
      <RowGroup>
        <Row
          title="Let Claude Code use Flux"
          htmlFor="settings-connector"
          description={connector.on ? "On while Flux is open" : "Off: Claude Code's requests are refused"}
          control={
            <Switch
              id="settings-connector"
              checked={connector.on}
              disabled={switching}
              onCheckedChange={(checked) => onSwitch(checked)}
            />
          }
        />
        <Row
          title="Last used"
          description={connector.last_tool ? `Claude called ${connector.last_tool}` : "Claude hasn't used it yet"}
          control={
            <span className="text-[13px] text-text-2" title={connector.last_used_at ?? undefined}>
              {connector.last_used_at ? relativeTime(connector.last_used_at) : "Never"}
            </span>
          }
        />
      </RowGroup>

      <div className="flex flex-col gap-2">
        <GroupLabel>Claude Code</GroupLabel>
        <p className="text-[13.5px] leading-[1.45] text-text-2">
          Run this once in a terminal. It adds Flux to Claude Code for every project; Flux has to be open while you use
          it. Claude Code asks before each change unless you allow the tool.
        </p>
        <CommandBox command={connector.command} />
      </div>

      <div className="flex flex-col gap-2">
        <GroupLabel>What Claude can do</GroupLabel>
        <RowGroup>
          {connector.tools.map((tool) => (
            <Row
              key={tool.name}
              title={tool.name}
              description={tool.description}
              control={<span className="text-[12px] text-text-3">{tool.read_only ? "Reads" : "Changes Flux"}</span>}
            />
          ))}
        </RowGroup>
      </div>

      <p className="text-[12.5px] leading-[1.5] text-text-3">
        The command holds a key that only opens the connector. To make a new one, delete{" "}
        <code className="font-mono">{dataDir ? `${dataDir}/mcp_key` : "mcp_key"}</code>, restart Flux and run the new
        command (after <code className="font-mono">claude mcp remove flux --scope user</code>).
      </p>
    </SettingsSection>
  )
}

/** The command with its key hidden on screen; Copy copies all of it. */
function CommandBox({ command }: { command: string }) {
  const [copied, setCopied] = useState(false)
  const shown = command.replace(/Bearer [^"]+/, "Bearer flux_••••••••")

  function copy() {
    navigator.clipboard.writeText(command).then(
      () => {
        setCopied(true)
        toast.success("Copied. Paste it in a terminal.")
        setTimeout(() => setCopied(false), 2000)
      },
      () => toast.error("Couldn't copy the command."),
    )
  }

  return (
    <div className="flex min-w-0 items-start gap-2.5 rounded-[10px] border border-border bg-sidebar py-2.5 pr-2.5 pl-3.5">
      <code className="min-w-0 flex-1 font-mono text-[12.5px] leading-[1.55] break-all text-text-2">{shown}</code>
      <button type="button" onClick={copy} className={smallButtonClass}>
        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  )
}
