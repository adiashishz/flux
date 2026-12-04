import type { ReactNode } from "react"
import { DialogClose } from "@/components/ui/dialog"
import { cn } from "@/utils/cn"

/** Shared pieces of the create / edit dialogs, so every modal looks the same. */

export const fieldClass =
  "w-full rounded-[10px] border border-border-strong bg-surface px-3 text-[15px] text-text outline-none transition-shadow placeholder:text-text-4 focus:border-brand focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-brand)_15%,transparent)]"

export function FieldLabel({ children, optional }: { children: ReactNode; optional?: boolean }) {
  return (
    <span className="text-[13px] font-medium text-text-2">
      {children}
      {optional && <span className="font-normal text-text-3"> · optional</span>}
    </span>
  )
}

export function CancelButton() {
  return (
    <DialogClose
      type="button"
      className="h-9 rounded-[9px] px-3.5 text-[13.5px] font-medium text-text-2 transition-colors hover:bg-hover hover:text-text"
    >
      Cancel
    </DialogClose>
  )
}

/** Ink primary. Submits the form, so Enter in any field submits too. */
export function SubmitButton({
  children,
  disabled,
  showEnterHint,
}: {
  children: ReactNode
  disabled?: boolean
  showEnterHint?: boolean
}) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className={cn(
        "flex h-9 items-center gap-2 rounded-[9px] bg-ink px-3.5 text-[13.5px] font-medium text-on-ink transition-opacity hover:opacity-90 disabled:opacity-40",
        showEnterHint && "pr-3",
      )}
    >
      {children}
      {showEnterHint && (
        <kbd aria-hidden="true" className="rounded-[4px] bg-on-ink/15 px-1.25 font-sans text-[11.5px] text-on-ink/75">
          ↵
        </kbd>
      )}
    </button>
  )
}
