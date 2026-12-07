import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { FileText, Search, Sparkles } from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { useUIStore } from "@/store/ui"
import { useSemanticSearch } from "@/hooks/queries/useSemanticSearch"
import { cn } from "@/lib/utils"
import { MOD_KEY } from "@/utils/platform"
import { previewText } from "@/utils/notePreview"
import { canvasPath } from "@/hooks/useOpenCard"
import { CanvasTile } from "@/components/common/CanvasTile"
import { MATCH_LABELS, matchStrength } from "./matchStrength"
import type { SearchResult } from "@/types"

const DEBOUNCE_MS = 300

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-border-strong bg-surface px-1 text-[11px] leading-4 text-text-2">{children}</kbd>
  )
}

export function SearchDialog() {
  const open = useUIStore((s) => s.searchOpen)
  const setSearchOpen = useUIStore((s) => s.setSearchOpen)
  const setSelectedCard = useUIStore((s) => s.setSelectedCard)
  const openEditor = useUIStore((s) => s.openEditor)
  const askAi = useUIStore((s) => s.askAi)
  const navigate = useNavigate()
  const [input, setInput] = useState("")
  const [query, setQuery] = useState("")
  const [highlight, setHighlight] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const { data: results, isFetching, isError } = useSemanticSearch(query)

  const rows = results ?? []
  const trimmed = input.trim()
  const askRowIndex = rows.length // the "Ask AI" row sits after the results
  const rowCount = trimmed ? rows.length + 1 : rows.length

  useEffect(() => {
    const timer = setTimeout(() => setQuery(trimmed), DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [trimmed])

  useEffect(() => setHighlight(0), [results])

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-row="${highlight}"]`)
      ?.scrollIntoView({ block: "nearest" })
  }, [highlight])

  // Cmd/Ctrl+K (listed in features/settings/shortcuts.ts).
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setSearchOpen(!useUIStore.getState().searchOpen)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [setSearchOpen])

  function handleOpenChange(next: boolean) {
    setSearchOpen(next)
    if (!next) {
      setInput("")
      setQuery("")
      setHighlight(0)
    }
  }

  function openResult(result: SearchResult) {
    if (result.kind === "canvas") {
      navigate(canvasPath(result.board_id, result.id))
    } else {
      navigate(`/boards/${result.board_id}`)
      setSelectedCard(result.id)
      openEditor()
    }
    handleOpenChange(false)
  }

  function handOffToAi() {
    if (!trimmed) return
    askAi(trimmed)
    setInput("")
    setQuery("")
  }

  function activate(index: number) {
    if (index === askRowIndex) handOffToAi()
    else if (rows[index]) openResult(rows[index])
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.nativeEvent.isComposing) return
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      handOffToAi()
    } else if (e.key === "Enter") {
      e.preventDefault()
      activate(highlight)
    } else if (e.key === "ArrowDown" && rowCount > 0) {
      e.preventDefault()
      setHighlight((i) => (i + 1) % rowCount)
    } else if (e.key === "ArrowUp" && rowCount > 0) {
      e.preventDefault()
      setHighlight((i) => (i - 1 + rowCount) % rowCount)
    }
  }

  const showEmpty = !isError && query.length >= 2 && !isFetching && rows.length === 0

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {/* The top stays put as results come in (so the input doesn't jump). Placed so the empty dialog sits a
          little above the middle of the window and the full one, with 420px of results, a little below. */}
      <DialogContent
        showCloseButton={false}
        className="top-[max(5rem,calc(50vh-200px))] max-w-[calc(100%-2rem)] translate-y-0 gap-0 overflow-hidden rounded-2xl border border-border p-0 shadow-[0_32px_80px_rgba(28,28,26,0.24),0_4px_12px_rgba(28,28,26,0.08)] ring-0 sm:max-w-[660px]"
      >
        <DialogTitle className="sr-only">Search cards by meaning</DialogTitle>
        <label className="flex h-14 items-center gap-3 border-b border-border-subtle px-4.5">
          <Search size={18} className="shrink-0 text-text-3" aria-hidden="true" />
          <span className="sr-only">Search cards</span>
          <input
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe what you're looking for…"
            role="combobox"
            aria-expanded={rowCount > 0}
            aria-controls="search-results"
            aria-activedescendant={rowCount > 0 ? `search-row-${highlight}` : undefined}
            className="min-w-0 flex-1 bg-transparent text-[16.5px] text-text outline-none placeholder:text-text-4"
          />
          <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11.5px] font-medium whitespace-nowrap text-brand-ink">
            By meaning
          </span>
        </label>

        <div ref={listRef} id="search-results" role="listbox" aria-label="Results" className="max-h-[420px] overflow-y-auto p-2">
          {isError && <p className="px-3 py-3 text-sm text-danger">Search failed. Try again.</p>}
          {showEmpty && <p className="px-3 py-3 text-sm text-text-3">No matching cards.</p>}
          {!trimmed && (
            <p className="px-3 py-3 text-sm text-text-3">
              Search finds cards by what they mean, not only the words in them.
            </p>
          )}

          {rows.length > 0 && <div className="px-2.5 pt-2 pb-1.5 text-xs font-semibold text-text-3">Cards</div>}
          {rows.map((result, i) => {
            const strength = matchStrength(result.score)
            const snippet = previewText(result.content_preview)
            return (
              <div
                key={result.id}
                id={`search-row-${i}`}
                data-row={i}
                role="option"
                aria-selected={highlight === i}
                onMouseMove={() => setHighlight(i)}
                onClick={() => openResult(result)}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-[10px] px-3 py-2.5",
                  highlight === i && "bg-hover"
                )}
              >
                {result.kind === "canvas" ? (
                  <CanvasTile size={18} className="mt-px" />
                ) : (
                  <FileText size={16} className="mt-0.5 shrink-0 text-text-3" aria-hidden="true" />
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-[550] text-text">{result.title}</span>
                    <span className="shrink-0 text-xs whitespace-nowrap text-text-3">
                      {result.board_title} · {result.column_title}
                    </span>
                  </div>
                  {snippet && <span className="truncate text-[13px] leading-normal text-text-2">{snippet}</span>}
                </div>
                <div
                  role="img"
                  aria-label={MATCH_LABELS[strength]}
                  title={`${MATCH_LABELS[strength]} (${Math.round(result.score * 100)}%)`}
                  className="mt-1.5 flex shrink-0 gap-0.5"
                >
                  {[1, 2, 3, 4].map((bar) => (
                    <span
                      key={bar}
                      className={cn("h-2.5 w-1 rounded-sm", bar <= strength ? "bg-brand" : "bg-border-strong")}
                    />
                  ))}
                </div>
              </div>
            )
          })}

          {trimmed && (
            <>
              {rows.length > 0 && <div className="mx-1 my-2 h-px bg-border-subtle" />}
              <div
                id={`search-row-${askRowIndex}`}
                data-row={askRowIndex}
                role="option"
                aria-selected={highlight === askRowIndex}
                onMouseMove={() => setHighlight(askRowIndex)}
                onClick={handOffToAi}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm text-text",
                  highlight === askRowIndex && "bg-hover"
                )}
              >
                <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-[7px] bg-brand-soft text-brand">
                  <Sparkles size={14} />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  Ask AI: <span className="text-text-2">“{trimmed}”</span>
                </span>
                <Kbd>{MOD_KEY}↵</Kbd>
              </div>
            </>
          )}
        </div>

        <div className="flex h-10 flex-wrap items-center gap-4 border-t border-border-subtle bg-canvas px-4.5 text-xs text-text-3">
          <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> navigate</span>
          <span><Kbd>↵</Kbd> open</span>
          <span><Kbd>Esc</Kbd> close</span>
          <div className="flex-1" />
          {query.length >= 2 && !isFetching && !isError && (
            <span>{rows.length} {rows.length === 1 ? "result" : "results"}</span>
          )}
          {isFetching && <span>Searching…</span>}
        </div>
      </DialogContent>
    </Dialog>
  )
}
