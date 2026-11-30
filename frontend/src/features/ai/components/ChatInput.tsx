import { useState } from "react"
import { ArrowUp, Square } from "lucide-react"

interface ChatInputProps {
  streaming: boolean
  disabled?: boolean
  scopeLabel?: string
  onSend: (text: string) => void
  onStop: () => void
}

export function ChatInput({ streaming, disabled = false, scopeLabel, onSend, onStop }: ChatInputProps) {
  const [value, setValue] = useState("")

  function submit() {
    if (!value.trim() || streaming || disabled) return
    onSend(value)
    setValue("")
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <div className="px-3.5 pt-3 pb-4">
      <label className="flex flex-col gap-2 rounded-[14px] border border-border bg-raised py-3 pr-3 pl-3.5 transition-colors focus-within:border-border-strong">
        <span className="sr-only">Message</span>
        <textarea
          rows={2}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={disabled ? "The assistant is not set up yet" : "Ask about your boards, or have me change them…"}
          className="max-h-40 resize-none bg-transparent text-sm leading-normal text-text outline-none placeholder:text-text-4 disabled:cursor-not-allowed"
        />
        <div className="flex items-center gap-2">
          <span className="flex-1 truncate text-xs text-text-3">{scopeLabel}</span>
          {streaming ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop"
              title="Stop"
              className="grid size-7.5 place-items-center rounded-[9px] border border-border-strong text-text transition-colors hover:bg-hover"
            >
              <Square size={12} fill="currentColor" />
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={!value.trim() || disabled}
              aria-label="Send"
              title="Send"
              className="grid size-7.5 place-items-center rounded-[9px] bg-ink text-on-ink transition-opacity hover:opacity-90 disabled:opacity-30"
            >
              <ArrowUp size={15} strokeWidth={2.2} />
            </button>
          )}
        </div>
      </label>
    </div>
  )
}
