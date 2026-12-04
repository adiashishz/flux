import { useEffect, useRef, useState } from "react"
import { cn } from "@/utils/cn"

interface InlineRenameInputProps {
  value: string
  /** Called with the trimmed new name, only when it changed and isn't empty. */
  onCommit: (value: string) => void
  /** Called once editing ends, whether it saved or not. */
  onDone: () => void
  /** Accessible name, e.g. "Workspace name". */
  label: string
  className?: string
}

/** Text is pre-selected. ↵ saves, Esc cancels, clicking away saves. */
export function InlineRenameInput({ value, onCommit, onDone, label, className }: InlineRenameInputProps) {
  const [draft, setDraft] = useState(value)
  const inputRef = useRef<HTMLInputElement>(null)
  const finished = useRef(false)

  useEffect(() => {
    // After the frame, so a closing menu handing focus back can't steal it.
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  function finish(save: boolean) {
    if (finished.current) return
    finished.current = true
    const trimmed = draft.trim()
    if (save && trimmed && trimmed !== value) onCommit(trimmed)
    onDone()
  }

  return (
    <input
      ref={inputRef}
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        // Keep keys away from drag handles, row links and global shortcuts.
        e.stopPropagation()
        if (e.key === "Enter") {
          e.preventDefault()
          finish(true)
        } else if (e.key === "Escape") {
          e.preventDefault()
          finish(false)
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={cn(
        "min-w-0 flex-1 rounded-[7px] bg-surface px-1.5 text-text outline-none ring-1 ring-brand shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-brand)_15%,transparent)] selection:bg-brand-soft selection:text-text",
        className,
      )}
    />
  )
}
