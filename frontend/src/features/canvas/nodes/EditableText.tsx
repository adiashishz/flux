import { useLayoutEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

interface EditableTextProps {
  value: string
  editing: boolean
  onCommit: (value: string) => void
  /** "commit": ↵ saves (⇧↵ adds a line), for shape labels. "newline": ↵ adds a line, for text and stickies. */
  enter?: "commit" | "newline"
  placeholder?: string
  className?: string
  /** Shown when not editing; defaults to the text itself. */
  children?: React.ReactNode
}

/**
 * Text on the canvas that turns into a textarea while editing. ⌘↵, Esc and clicking away all save:
 * nothing typed is thrown away. The textarea is marked nodrag/nopan/nowheel so React Flow leaves it alone.
 */
export function EditableText({ value, editing, onCommit, enter = "newline", placeholder, className, children }: EditableTextProps) {
  if (!editing) {
    return (
      <div className={cn("break-words whitespace-pre-wrap", className)}>
        {children ?? (value || <span className="text-text-4">{placeholder}</span>)}
      </div>
    )
  }
  return <Editor value={value} onCommit={onCommit} enter={enter} placeholder={placeholder} className={className} />
}

function Editor({ value, onCommit, enter, placeholder, className }: Omit<EditableTextProps, "editing" | "children">) {
  const [draft, setDraft] = useState(value)
  const ref = useRef<HTMLTextAreaElement>(null)
  const done = useRef(false)

  // A node React Flow has just added stays hidden until it's measured, and hidden elements can't take
  // focus, so keep trying for a few frames.
  useLayoutEffect(() => {
    let frame = 0
    let tries = 0
    const focus = () => {
      const el = ref.current
      if (!el) return
      el.focus()
      if (document.activeElement === el) el.select()
      else if (tries++ < 10) frame = requestAnimationFrame(focus)
    }
    focus()
    return () => cancelAnimationFrame(frame)
  }, [])

  // Grow with the text (field-sizing isn't everywhere yet).
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "0px"
    el.style.height = `${el.scrollHeight}px`
  }, [draft])

  function finish() {
    if (done.current) return
    done.current = true
    onCommit(draft)
  }

  return (
    <textarea
      ref={ref}
      value={draft}
      rows={1}
      aria-label="Text"
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={finish}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        // Keep Delete/Backspace/V/R… for the text, not the canvas shortcuts. Escape always propagates
        // (base-ui closes popups from a document listener); the canvas shortcuts ignore text fields.
        if (e.key !== "Escape") e.stopPropagation()
        if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) {
          e.preventDefault()
          finish()
        } else if (e.key === "Enter" && enter === "commit" && !e.shiftKey) {
          e.preventDefault()
          finish()
        }
      }}
      className={cn(
        "nodrag nopan nowheel block w-full resize-none overflow-hidden border-0 bg-transparent p-0 outline-none placeholder:text-text-4",
        className
      )}
    />
  )
}
