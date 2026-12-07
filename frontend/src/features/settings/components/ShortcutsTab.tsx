import { Fragment, useMemo } from "react"
import { shortcutGroups } from "../shortcuts"
import { GroupLabel, Kbd, SettingsSection } from "./SettingsParts"

export function ShortcutsTab() {
  const groups = useMemo(() => shortcutGroups(), [])
  return (
    <SettingsSection title="Shortcuts" description="Keys that work in Flux. Menus also show theirs next to each item.">
      {groups.map((group) => (
        <div key={group.title} className="flex flex-col gap-2">
          <GroupLabel>{group.title}</GroupLabel>
          <dl
            className={
              group.shortcuts.length > 6
                ? "grid grid-cols-2 gap-x-6 rounded-xl border border-border px-3.5 py-1"
                : "flex flex-col rounded-xl border border-border px-3.5 py-1"
            }
          >
            {group.shortcuts.map((s) => (
              <div key={s.label} className="flex min-h-9 items-center gap-3 border-b border-border-subtle py-1.5 last:border-b-0">
                <dt className="min-w-0 flex-1 text-[13.5px] text-text">{s.label}</dt>
                <dd className="flex shrink-0 items-center gap-1">
                  {s.keys.map((key, i) => (
                    <Fragment key={i}>
                      <Kbd>{key}</Kbd>
                    </Fragment>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </SettingsSection>
  )
}
