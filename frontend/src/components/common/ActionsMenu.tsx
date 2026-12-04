import { Fragment, useRef, useState, type ReactNode } from "react"
import { MoreHorizontal } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/utils/cn"
import { stopUnlessEscape } from "./EventBoundary"

export interface MenuAction {
  label: string
  icon?: ReactNode
  onSelect: () => void
  /** "rename" runs on F2 and keeps focus off the trigger (the rename input takes it); "delete" runs on ⌫ / Delete. */
  role?: "rename" | "delete"
  /** Draws a separator above this item. */
  separatorBefore?: boolean
}

const SHORTCUT_LABEL = { rename: "F2", delete: "⌫" } as const

interface ActionsMenuProps {
  /** e.g. "Board actions" */
  label: string
  actions: MenuAction[]
  align?: "start" | "center" | "end"
  /** Classes for the ⋯ button, e.g. to hide it until its row is hovered (keep `data-popup-open:` visible). */
  triggerClassName?: string
  iconSize?: number
}

/** The ⋯ menu used on boards, columns, workspaces and cards. */
export function ActionsMenu({ label, actions, align = "end", triggerClassName, iconSize = 15 }: ActionsMenuProps) {
  const [open, setOpen] = useState(false)
  const returnFocus = useRef(true)

  function run(action: MenuAction) {
    returnFocus.current = action.role !== "rename"
    setOpen(false)
    action.onSelect()
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    // The popup is portalled, but React events still bubble to the row (card Enter-to-open, etc.).
    stopUnlessEscape(e)
    const role = e.key === "F2" ? "rename" : e.key === "Backspace" || e.key === "Delete" ? "delete" : null
    const action = role && actions.find((a) => a.role === role)
    if (!action) return
    e.preventDefault()
    run(action)
  }

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        if (next) returnFocus.current = true
        setOpen(next)
      }}
    >
      <DropdownMenuTrigger
        aria-label={label}
        // Rows that hold the menu are often drag handles or links: keep the press to the menu.
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={stopUnlessEscape}
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-[7px] text-text-3 transition-colors outline-none hover:bg-hover hover:text-text focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-hover data-popup-open:text-text",
          triggerClassName,
        )}
      >
        <MoreHorizontal size={iconSize} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        aria-label={label}
        className="w-[220px]"
        finalFocus={() => returnFocus.current}
        onKeyDown={handleKeyDown}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {actions.map((action) => (
          <Fragment key={action.label}>
            {action.separatorBefore && <DropdownMenuSeparator />}
            <DropdownMenuItem
              variant={action.role === "delete" ? "destructive" : "default"}
              onClick={() => run(action)}
            >
              <span className="grid w-4 place-items-center">{action.icon}</span>
              <span className="flex-1">{action.label}</span>
              {action.role && <DropdownMenuShortcut>{SHORTCUT_LABEL[action.role]}</DropdownMenuShortcut>}
            </DropdownMenuItem>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
