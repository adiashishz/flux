import { FileText, Pin } from "lucide-react"
import { cn } from "@/lib/utils"
import relativeTime from "@/utils/relativeTime"
import type { Note } from "@/types"

interface NoteListProps {
  notes: Note[]
  onOpen: (note: Note) => void
  onNew: () => void
}

/** Standalone notes on Home, most recently edited first. */
export function NoteList({ notes, onOpen, onNew }: NoteListProps) {
  return (
    <section aria-labelledby="notes-h" className="flex flex-col gap-2.5">
      <div className="flex h-7.5 items-center gap-2">
        <h2 id="notes-h" className="flex-1 text-[15px] font-semibold tracking-[-0.01em] text-text">
          Notes
        </h2>
        <span className="text-[12.5px] text-text-3">recently edited</span>
      </div>
      {notes.length === 0 ? (
        <div className="flex flex-col items-start gap-2 rounded-[14px] border border-dashed border-border-strong px-4 py-5">
          <p className="text-sm text-text-3">Notes are pages that don't belong to a board.</p>
          <button
            type="button"
            onClick={onNew}
            className="text-[13px] font-medium text-brand-ink underline-offset-2 hover:underline"
          >
            Write a note
          </button>
        </div>
      ) : (
        <ul className="max-h-[max(320px,calc(100vh-380px))] overflow-y-auto overscroll-contain rounded-[14px] border border-border">
          {notes.map((note) => (
            <li key={note.id} className="border-t border-border-subtle bg-surface first:border-t-0">
              <button
                type="button"
                onClick={() => onOpen(note)}
                className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-hover"
              >
                <FileText size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-text-3" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[13.5px] font-medium text-text">{note.title || "Untitled"}</span>
                    {note.pinned && <Pin size={11} aria-label="Pinned" className="shrink-0 text-text-3" />}
                  </span>
                  {note.content_preview && (
                    <span className="truncate text-xs text-text-2">{note.content_preview}</span>
                  )}
                  <span className="flex items-center gap-2 text-xs text-text-3">
                    {note.checklist_total > 0 && <ChecklistProgress done={note.checklist_done} total={note.checklist_total} />}
                    {/* Right of the progress bar; on the left when there's no checklist. */}
                    <span className={cn("min-w-0 truncate", note.checklist_total > 0 && "ml-auto")}>
                      {relativeTime(note.updated_at)}
                    </span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** The note's checklist as a short bar and "2/4", left of the edit time on the same line, so rows keep their height. */
function ChecklistProgress({ done, total }: { done: number; total: number }) {
  const complete = done === total
  return (
    <span className="flex shrink-0 items-center gap-1.5" title={`${done} of ${total} checklist items done`}>
      <span aria-hidden="true" className="h-1 w-12 overflow-hidden rounded-full bg-border-subtle">
        <span
          className={cn("block h-full rounded-full", complete ? "bg-success" : "bg-brand")}
          style={{ width: `${Math.round((100 * done) / total)}%` }}
        />
      </span>
      <span className="text-[11px] tabular-nums">
        <span className="sr-only">Checklist </span>
        {done}/{total}
      </span>
    </span>
  )
}
