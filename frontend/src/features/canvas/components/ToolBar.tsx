import { Circle, Diamond, FileSymlink, Frame, Hand, MousePointer2, MoveUpRight, PenLine, Square, StickyNote, Type } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Tool } from "../model"

export const TOOLS: { tool: Tool; label: string; key: string; icon: React.ReactNode; separatorBefore?: boolean }[] = [
  { tool: "select", label: "Select", key: "V", icon: <MousePointer2 /> },
  { tool: "hand", label: "Hand", key: "H", icon: <Hand /> },
  { tool: "rect", label: "Rectangle", key: "R", icon: <Square />, separatorBefore: true },
  { tool: "ellipse", label: "Ellipse", key: "O", icon: <Circle /> },
  { tool: "diamond", label: "Diamond", key: "D", icon: <Diamond /> },
  { tool: "arrow", label: "Arrow", key: "A", icon: <MoveUpRight /> },
  { tool: "draw", label: "Draw", key: "P", icon: <PenLine /> },
  { tool: "text", label: "Text", key: "T", icon: <Type /> },
  { tool: "sticky", label: "Sticky note", key: "S", icon: <StickyNote /> },
  { tool: "frame", label: "Frame", key: "F", icon: <Frame />, separatorBefore: true },
  { tool: "card", label: "Link a card", key: "L", icon: <FileSymlink /> },
]

/** Floating tool bar at the top centre; each tool shows its key. */
export function ToolBar({ tool, onChange }: { tool: Tool; onChange: (tool: Tool) => void }) {
  return (
    <div
      role="toolbar"
      aria-label="Canvas tools"
      className="absolute top-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border border-border bg-surface p-[5px] shadow-[0_8px_24px_rgba(28,28,26,0.08),0_1px_2px_rgba(28,28,26,0.05)]"
    >
      {TOOLS.map((t) => {
        const active = t.tool === tool
        return (
          <span key={t.tool} className="contents">
            {t.separatorBefore && <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />}
            <button
              type="button"
              aria-label={t.label}
              aria-pressed={active}
              title={`${t.label} (${t.key})`}
              onClick={() => onChange(t.tool)}
              className={cn(
                "relative grid size-9 place-items-center rounded-lg transition-colors [&_svg]:size-[17px] [&_svg]:stroke-[1.7]",
                active ? "bg-ink text-on-ink" : "text-text-2 hover:bg-hover hover:text-text"
              )}
            >
              {t.icon}
              <span aria-hidden="true" className={cn("absolute right-[3px] bottom-px text-[8.5px]", active ? "text-on-ink/70" : "text-text-4")}>
                {t.key}
              </span>
            </button>
          </span>
        )
      })}
    </div>
  )
}
