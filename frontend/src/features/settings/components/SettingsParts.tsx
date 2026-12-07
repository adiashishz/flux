import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** Building blocks shared by the Settings tabs, after the Settings board in the design artifact. */

export function SettingsSection({
  title,
  description,
  children,
  footer,
}: {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <section aria-label={title} className="flex h-full min-w-0 flex-col">
      <header className="flex flex-col gap-1 px-6 pt-5">
        <h2 className="text-[17px] font-[620] tracking-[-0.015em] text-text">{title}</h2>
        {description && <p className="text-[13.5px] leading-[1.45] text-text-2">{description}</p>}
      </header>
      <div className="flex min-w-0 flex-1 flex-col gap-[22px] px-6 py-5">{children}</div>
      {footer && (
        <footer className="sticky bottom-0 flex items-center gap-2 border-t border-border-subtle bg-surface px-6 py-3.5">
          {footer}
        </footer>
      )}
    </section>
  )
}

/** A bordered group of rows ("Open Flux to", "Start when I log in"). */
export function RowGroup({ children }: { children: ReactNode }) {
  return <div className="flex flex-col divide-y divide-border-subtle rounded-xl border border-border">{children}</div>
}

export function Row({
  title,
  description,
  control,
  htmlFor,
}: {
  title: string
  description?: ReactNode
  control: ReactNode
  htmlFor?: string
}) {
  const Text = htmlFor ? "label" : "div"
  return (
    <div className="flex items-center gap-3 px-3.5 py-3">
      <Text htmlFor={htmlFor} className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[14px] font-[550] text-text">{title}</span>
        {description && <span className="text-[12.5px] text-text-2">{description}</span>}
      </Text>
      {control}
    </div>
  )
}

export function GroupLabel({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <span id={id} className="text-[13px] font-medium text-text-2">
      {children}
    </span>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-grid h-[22px] min-w-[22px] place-items-center rounded-[5px] border border-border bg-bg px-1.5 font-sans text-[11.5px] font-medium text-text-2 shadow-[0_1px_0_var(--color-border)]">
      {children}
    </kbd>
  )
}

export const smallButtonClass =
  "flex h-[30px] shrink-0 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-2.5 text-[12.5px] font-medium text-text transition-colors hover:bg-hover disabled:opacity-50"

/** A path on this computer, with buttons after it (Open folder). */
export function PathRow({ icon, path, children }: { icon: ReactNode; path: string; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-[10px] border border-border bg-sidebar py-2.5 pr-2.5 pl-3.5">
      <span className="shrink-0 text-text-3 [&_svg]:size-4">{icon}</span>
      <code title={path} className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-text-2">
        {path}
      </code>
      {children}
    </div>
  )
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex shrink-0 rounded-[9px] bg-hover p-[3px]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-7 rounded-[7px] px-2.5 text-[12.5px] transition-colors",
            value === o.value ? "bg-surface font-medium text-text shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "text-text-2 hover:text-text",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
