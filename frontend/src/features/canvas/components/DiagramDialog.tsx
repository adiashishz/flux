import { useState } from "react"
import { CircleAlert, Sparkles } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { CancelButton, SubmitButton, fieldClass } from "@/components/common/dialogParts"
import { cn } from "@/lib/utils"

const EXAMPLES = ["How a request reaches the database", "Signup flow with email verification", "Release checklist as a flowchart"]

/** Describe a diagram; the model returns shapes and arrows, and the canvas lays them out in a new frame. */
export function DiagramDialog({
  open,
  onOpenChange,
  hasNotes,
  pending,
  error,
  onGenerate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Offer "use this card's notes" only when there are some. */
  hasNotes: boolean
  pending: boolean
  error: string | null
  onGenerate: (prompt: string, useNotes: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-[500px]">
        {open && <DiagramForm hasNotes={hasNotes} pending={pending} error={error} onGenerate={onGenerate} />}
      </DialogContent>
    </Dialog>
  )
}

function DiagramForm({ hasNotes, pending, error, onGenerate }: Omit<Parameters<typeof DiagramDialog>[0], "open" | "onOpenChange">) {
  const [prompt, setPrompt] = useState("")
  const [useNotes, setUseNotes] = useState(hasNotes)
  const ready = prompt.trim().length > 0 && !pending

  return (
    <form
      className="flex flex-col gap-[18px]"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready) onGenerate(prompt.trim(), useNotes)
      }}
    >
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Sparkles size={17} className="text-brand" aria-hidden="true" />
          Diagram with AI
        </DialogTitle>
        <DialogDescription>Describe what to draw. It's added to the canvas in a new frame, and one undo removes it.</DialogDescription>
      </DialogHeader>

      <textarea
        autoFocus
        value={prompt}
        maxLength={1000}
        rows={4}
        aria-label="What to draw"
        placeholder="The services in our app and how a request flows between them…"
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          // ↵ generates, ⇧↵ adds a line, like the other dialogs' Enter-submits.
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            e.currentTarget.form?.requestSubmit()
          }
        }}
        className={cn(fieldClass, "resize-none py-2.5 leading-normal")}
      />

      <div className="-mt-2 flex flex-wrap gap-1.5">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => setPrompt(example)}
            className="rounded-full border border-border px-2.5 py-1 text-[12.5px] text-text-2 transition-colors hover:bg-hover hover:text-text"
          >
            {example}
          </button>
        ))}
      </div>

      {hasNotes && (
        <label className="flex items-center gap-2 text-[13.5px] text-text-2">
          <input type="checkbox" checked={useNotes} onChange={(e) => setUseNotes(e.target.checked)} className="size-[15px] accent-brand" />
          Use this card's notes as background
        </label>
      )}

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-[10px] bg-danger-soft px-3 py-2.5 text-[13px] text-danger-ink">
          <CircleAlert size={15} className="mt-px shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      <DialogFooter>
        <CancelButton />
        <SubmitButton disabled={!ready} showEnterHint>
          {pending ? "Drawing…" : "Generate"}
        </SubmitButton>
      </DialogFooter>
    </form>
  )
}
