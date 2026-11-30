import { ListFilter, X } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { TagChip } from "@/features/tags/TagChip"
import { cn } from "@/lib/utils"
import type { Tag } from "@/types"

interface TagFilterMenuProps {
  tags: Tag[]
  selected: string[]
  onChange: (tagIds: string[]) => void
}

/** Board toolbar filter: show only cards with any of the chosen tags. */
export function TagFilterMenu({ tags, selected, onChange }: TagFilterMenuProps) {
  const active = tags.filter((t) => selected.includes(t.id))
  return (
    <div className="flex items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={tags.length === 0}
          title={tags.length === 0 ? "No tags on this board yet" : undefined}
          className={cn(
            "flex h-7.5 items-center gap-1.5 rounded-md px-2.5 text-[13px] transition-colors disabled:opacity-40",
            active.length ? "bg-brand-soft font-medium text-brand-ink" : "text-text-2 hover:bg-hover hover:text-text"
          )}
        >
          <ListFilter size={14} aria-hidden="true" />
          {active.length ? `Filtered by ${active.map((t) => t.name).join(", ")}` : "Filter"}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Show cards tagged</DropdownMenuLabel>
            {tags.map((tag) => (
              <DropdownMenuCheckboxItem
                key={tag.id}
                checked={selected.includes(tag.id)}
                onCheckedChange={(on) =>
                  onChange(on ? [...selected, tag.id] : selected.filter((id) => id !== tag.id))
                }
              >
                <TagChip tag={tag} />
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {active.length > 0 && (
        <button
          type="button"
          onClick={() => onChange([])}
          aria-label="Clear filter"
          title="Clear filter (dragging is off while filtered)"
          className="grid size-7 place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text"
        >
          <X size={14} />
        </button>
      )}
    </div>
  )
}
