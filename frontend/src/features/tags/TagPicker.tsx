import { useState } from "react"
import { Check, Plus, Tag as TagIcon } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { TagChip } from "./TagChip"
import { TAG_COLORS, TAG_TONES } from "./tagTones"
import { matchTags } from "./tagLogic"
import type { Tag, TagColor } from "@/types"

interface TagPickerProps {
  allTags: Tag[]
  selected: Tag[]
  onChange: (tagIds: string[]) => void
  onCreate: (name: string) => Promise<Tag>
  onRecolor: (tag: Tag, color: TagColor) => void
}

/** The note's Tags row: chips that open a searchable list; type a new name to create a tag. */
export function TagPicker({ allTags, selected, onChange, onCreate, onRecolor }: TagPickerProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [creating, setCreating] = useState(false)
  const selectedIds = selected.map((t) => t.id)
  const { matches, canCreate } = matchTags(allTags, query)

  function toggle(tag: Tag) {
    onChange(selectedIds.includes(tag.id) ? selectedIds.filter((id) => id !== tag.id) : [...selectedIds, tag.id])
  }

  async function create() {
    if (!canCreate || creating) return
    setCreating(true)
    try {
      const tag = await onCreate(query.trim())
      onChange([...selectedIds, tag.id])
      setQuery("")
    } finally {
      setCreating(false)
    }
  }

  function nextColor(color: TagColor): TagColor {
    return TAG_COLORS[(TAG_COLORS.indexOf(color) + 1) % TAG_COLORS.length]
  }

  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (!next) setQuery("") }}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={selected.length ? `Tags: ${selected.map((t) => t.name).join(", ")}. Change` : "Add tags"}
            className="-ml-1 flex min-h-7 flex-wrap items-center gap-1.5 rounded-md px-1 py-0.5 text-left transition-colors hover:bg-hover"
          />
        }
      >
        {selected.length > 0 ? (
          selected.map((tag) => <TagChip key={tag.id} tag={tag} className="text-xs" />)
        ) : (
          <span className="flex items-center gap-1.5 px-1 text-[13px] text-text-3">
            <TagIcon size={13} aria-hidden="true" /> Add tags
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 gap-0 p-0">
        <div className="border-b border-border-subtle p-2">
          <label className="sr-only" htmlFor="tag-search">Find or create a tag</label>
          <input
            id="tag-search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault()
                if (matches.length === 1 && !canCreate) toggle(matches[0])
                else create()
              }
            }}
            placeholder="Find or create a tag…"
            maxLength={40}
            className="h-8 w-full rounded-md bg-hover px-2.5 text-[13px] text-text outline-none placeholder:text-text-4"
          />
        </div>
        <ul className="max-h-64 overflow-y-auto p-1" aria-label="Tags">
          {matches.map((tag) => {
            const on = selectedIds.includes(tag.id)
            return (
              <li key={tag.id} className="group flex items-center gap-1 rounded-md hover:bg-hover">
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={on}
                  onClick={() => toggle(tag)}
                  className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left"
                >
                  <span className={cn("grid size-4 shrink-0 place-items-center rounded border", on ? "border-brand bg-brand text-on-brand" : "border-border-strong")}>
                    {on && <Check size={11} strokeWidth={3} aria-hidden="true" />}
                  </span>
                  <TagChip tag={tag} />
                </button>
                <button
                  type="button"
                  onClick={() => onRecolor(tag, nextColor(tag.color))}
                  aria-label={`Change ${tag.name} colour`}
                  title="Change colour"
                  className="mr-1 grid size-6 shrink-0 place-items-center rounded opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <span className={cn("size-2.5 rounded-full", TAG_TONES[tag.color].dot)} />
                </button>
              </li>
            )
          })}
          {matches.length === 0 && !canCreate && <li className="px-2 py-2 text-[13px] text-text-3">No tags yet. Type a name to create one.</li>}
          {canCreate && (
            <li>
              <button
                type="button"
                onClick={create}
                disabled={creating}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-text hover:bg-hover disabled:opacity-50"
              >
                <Plus size={14} aria-hidden="true" className="text-text-3" />
                Create <span className="font-medium">“{query.trim()}”</span>
              </button>
            </li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
