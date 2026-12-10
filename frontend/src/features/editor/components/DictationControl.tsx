import { Loader2, Mic, Square, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { isMac } from "@/utils/platform"
import { formatSeconds, type DictationState } from "../useDictation"

export const DICTATE_LABEL = `Dictate (${isMac ? "⌘⇧D" : "Ctrl+Shift+D"}, or hold to talk)`

interface DictationControlProps {
  state: DictationState
  seconds: number
  /** The live model: the words are already in, so stopping only finishes them. */
  live: boolean
  compact: boolean
  onToggle: () => void
  onCancel: () => void
}

/** The toolbar's end: a mic; while recording, the time, Stop and Cancel; then "Transcribing…". */
export function DictationControl({ state, seconds, live, compact, onToggle, onCancel }: DictationControlProps) {
  const size = compact ? "size-6" : "size-7"
  // onMouseDown + preventDefault: the editor keeps its focus and cursor, where the text goes.
  const press = (action: () => void) => (event: React.MouseEvent) => {
    event.preventDefault()
    action()
  }

  if (state === "recording") {
    return (
      <div className="ml-auto flex items-center gap-1" role="status" aria-live="polite">
        <span className="flex items-center gap-1.5 pr-1 text-xs tabular-nums text-danger">
          <span className="size-2 animate-pulse rounded-full bg-danger" aria-hidden />
          <span className="sr-only">Recording</span>
          {formatSeconds(seconds)}
        </span>
        <ControlButton label={live ? "Stop dictation" : "Stop and transcribe"} size={size} onMouseDown={press(onToggle)} className="text-danger hover:text-danger">
          <Square size={12} fill="currentColor" />
        </ControlButton>
        <ControlButton label={live ? "Stop and drop the dimmed words" : "Cancel dictation"} size={size} onMouseDown={press(onCancel)}>
          <X size={14} />
        </ControlButton>
      </div>
    )
  }

  if (state === "transcribing" || state === "starting") {
    return (
      <div className="ml-auto flex items-center gap-1.5 pr-1 text-xs text-text-3" role="status" aria-live="polite">
        <Loader2 size={13} className="animate-spin" />
        {!compact && (state === "starting" ? "Starting…" : live ? "Finishing…" : "Transcribing…")}
      </div>
    )
  }

  return (
    <ControlButton label={DICTATE_LABEL} size={size} onMouseDown={press(onToggle)} className="ml-auto">
      <Mic size={14} />
    </ControlButton>
  )
}

function ControlButton({
  label,
  size,
  className,
  children,
  onMouseDown,
}: {
  label: string
  size: string
  className?: string
  children: React.ReactNode
  onMouseDown: (event: React.MouseEvent) => void
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            onMouseDown={onMouseDown}
            className={cn(
              "grid place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text",
              size,
              className,
            )}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}
