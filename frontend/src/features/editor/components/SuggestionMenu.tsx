import { forwardRef, useEffect, useImperativeHandle, useState } from "react"
import { cn } from "@/lib/utils"

export interface MenuItem {
  key: string
  label: string
  /** Shown under or beside the label (board · column, a markdown hint…). */
  detail?: string
  group?: string
  icon?: React.ReactNode
}

export interface SuggestionMenuHandle {
  onKeyDown: (event: KeyboardEvent) => boolean
}

interface SuggestionMenuProps {
  items: MenuItem[]
  title: string
  empty: string
  onSelect: (item: MenuItem) => void
  detailInline?: boolean
}

/** The floating list for [[ and / — arrow keys, Enter, hover. Escape is handled by the suggestion plugin. */
export const SuggestionMenu = forwardRef<SuggestionMenuHandle, SuggestionMenuProps>(function SuggestionMenu(
  { items, title, empty, onSelect, detailInline },
  ref
) {
  const [active, setActive] = useState(0)
  useEffect(() => setActive(0), [items])

  useImperativeHandle(ref, () => ({
    onKeyDown(event) {
      if (!items.length) return false
      if (event.key === "ArrowDown") {
        setActive((i) => (i + 1) % items.length)
        return true
      }
      if (event.key === "ArrowUp") {
        setActive((i) => (i - 1 + items.length) % items.length)
        return true
      }
      if (event.key === "Enter" || event.key === "Tab") {
        onSelect(items[active])
        return true
      }
      return false
    },
  }))

  let lastGroup: string | undefined
  return (
    <div
      role="listbox"
      aria-label={title}
      className="max-h-80 w-80 overflow-y-auto rounded-xl border border-border bg-raised p-1.5 text-[13.5px] leading-snug shadow-[0_16px_40px_rgba(28,28,26,0.14),0_2px_6px_rgba(28,28,26,0.06)]"
    >
      {items.length === 0 && <div className="px-2 py-2 text-[13px] text-text-3">{empty}</div>}
      {items.map((item, i) => {
        const heading = item.group !== lastGroup ? item.group : undefined
        lastGroup = item.group
        return (
          <div key={item.key}>
            {heading && (
              <div className={cn("px-2 pt-1.5 pb-1 text-[11.5px] font-semibold text-text-3", i > 0 && "mt-1 border-t border-border-subtle pt-2")}>
                {heading}
              </div>
            )}
            <div
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault()
                onSelect(item)
              }}
              onMouseMove={() => setActive(i)}
              className={cn("flex cursor-pointer items-center gap-2.5 rounded-[7px] px-2 py-1.5", i === active && "bg-hover")}
            >
              {item.icon && <span className="grid size-7 shrink-0 place-items-center rounded-[7px] border border-border bg-surface text-text-2">{item.icon}</span>}
              <div className={cn("min-w-0 flex-1", detailInline ? "flex items-center gap-2" : "flex flex-col")}>
                <span className="truncate text-text">{item.label}</span>
                {item.detail && (
                  <span className={cn("truncate text-xs text-text-3", detailInline && "ml-auto font-mono")}>{item.detail}</span>
                )}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
})
