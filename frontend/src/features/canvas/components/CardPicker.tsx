import { useEffect, useRef, useState } from "react"
import { cardPlace } from "@/utils/cardPlace"
import { FileText, Search } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { CanvasTile } from "@/components/common/CanvasTile"
import { useDebounce } from "@/hooks/useDebounce"
import { cn } from "@/lib/utils"
import type { SearchResult } from "@/types"

type Match = Omit<SearchResult, "score">

/** Search cards by title and pick one to place on (or link from) the canvas. */
export function CardPicker({
  open,
  onOpenChange,
  title,
  search,
  excludeId,
  onPick,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** Title search, passed down by the page (the same one the note editor's [[ links use). */
  search: (q: string) => Promise<Match[]>
  excludeId: string
  onPick: (card: Match) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-3 sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Find a card by its title. It shows its live title on the canvas.</DialogDescription>
        </DialogHeader>
        {/* Mounted per opening, so the search starts empty. */}
        {open && <Picker search={search} excludeId={excludeId} onPick={onPick} />}
      </DialogContent>
    </Dialog>
  )
}

function Picker({ search, excludeId, onPick }: Pick<Parameters<typeof CardPicker>[0], "search" | "excludeId" | "onPick">) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<Match[]>([])
  const [loading, setLoading] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const debounced = useDebounce(query.trim(), 200)
  const latest = useRef("")

  useEffect(() => {
    latest.current = debounced
    if (!debounced) {
      setResults([])
      return
    }
    setLoading(true)
    search(debounced)
      .then((rows) => {
        if (latest.current !== debounced) return
        setResults(rows.filter((r) => r.id !== excludeId))
        setHighlight(0)
      })
      .catch(() => latest.current === debounced && setResults([]))
      .finally(() => latest.current === debounced && setLoading(false))
  }, [debounced, search, excludeId])

  return (
    <div className="flex flex-col gap-2">
      <label className="flex h-[42px] items-center gap-2.5 rounded-[10px] border border-border-strong bg-surface px-3 focus-within:border-brand focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-brand)_15%,transparent)]">
        <Search size={15} className="shrink-0 text-text-3" aria-hidden="true" />
        <input
          autoFocus
          value={query}
          aria-label="Card title"
          placeholder="Search cards…"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault()
              setHighlight((h) => Math.min(h + 1, results.length - 1))
            } else if (e.key === "ArrowUp") {
              e.preventDefault()
              setHighlight((h) => Math.max(h - 1, 0))
            } else if (e.key === "Enter" && results[highlight]) {
              e.preventDefault()
              onPick(results[highlight])
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-text-4"
        />
      </label>
      <ul role="listbox" aria-label="Cards" className="flex max-h-[300px] min-h-[120px] flex-col gap-0.5 overflow-y-auto">
        {results.map((card, i) => (
          <li key={card.id} role="option" aria-selected={i === highlight}>
            <button
              type="button"
              onMouseEnter={() => setHighlight(i)}
              onClick={() => onPick(card)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left",
                i === highlight ? "bg-hover" : "hover:bg-hover"
              )}
            >
              {card.kind === "canvas" ? (
                <CanvasTile size={22} />
              ) : (
                <FileText size={16} className="mx-[3px] shrink-0 text-text-3" aria-hidden="true" />
              )}
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-text">{card.title}</span>
              <span className="shrink-0 truncate text-[12px] text-text-3">
                {cardPlace(card)}
              </span>
            </button>
          </li>
        ))}
        {!loading && debounced && results.length === 0 && (
          <li className="px-2.5 py-6 text-center text-[13px] text-text-3">No cards match “{debounced}”.</li>
        )}
        {!debounced && <li className="px-2.5 py-6 text-center text-[13px] text-text-3">Type to search your cards.</li>}
      </ul>
    </div>
  )
}
