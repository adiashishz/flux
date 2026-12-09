import { useEffect, useRef, useState } from "react"
import { Link, useLocation, useMatch, useNavigate } from "react-router-dom"
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Home,
  Kanban,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sparkles,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useUIStore } from "@/store/ui"
import { useUpdateWorkspace, useWorkspaceDetails, useWorkspaces } from "@/hooks/queries/useWorkspaces"
import { usePinnedBoards, useUpdateBoard } from "@/hooks/queries/useBoards"
import { WorkspaceDialog } from "@/features/workspace/components/WorkspaceDialog"
import { WorkspaceActions } from "@/features/workspace/components/WorkspaceActions"
import { BoardActions } from "@/features/board/components/BoardActions"
import { WorkspaceTile } from "@/components/common/WorkspaceTile"
import { InlineRenameInput } from "@/components/common/InlineRenameInput"
import { usePinnedCards } from "@/hooks/queries/useCards"
import { useCreateNote, useNotes } from "@/hooks/queries/useNotes"
import { FluxMark } from "./FluxMark"
import { MOD_KEY as MOD } from "@/utils/platform"
import { boardPath, notePath, useOpenCard } from "@/hooks/useOpenCard"
import type { WorkspaceDetail } from "@/types"

/** Pinned boards and cards share this many rows. */
const PINNED_LIMIT = 8
/** Notes shown before "Show all". */
const NOTES_LIMIT = 6

/** Sidebar sections that collapse, and whether each is collapsed. Remembered in localStorage. */
type Section = "workspaces" | "notes"
const SECTIONS_KEY = "flux.sidebarCollapsed"

function readCollapsed(): Record<Section, boolean> {
  try {
    const stored = JSON.parse(localStorage.getItem(SECTIONS_KEY) ?? "{}")
    return { workspaces: stored.workspaces === true, notes: stored.notes === true }
  } catch {
    return { workspaces: false, notes: false }
  }
}

/** What is being renamed in place: a workspace row or a board row. */
type Renaming = { kind: "workspace" | "board"; id: string } | null

/** Pointer over these (menus and dialogs opened from the sidebar, portalled out of it) keeps a peeking sidebar out. */
const KEEP_PEEK = '[role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"]'
/** How long the pointer rests on the collapsed rail before the sidebar slides out, and lingers after it leaves. */
const PEEK_OPEN_MS = 250
const PEEK_CLOSE_MS = 300

export function Sidebar() {
  const sidebarOpen = useUIStore((s) => s.sidebarOpen)
  const toggleSidebar = useUIStore((s) => s.toggleSidebar)
  const setSidebarOpen = useUIStore((s) => s.setSidebarOpen)
  const setSearchOpen = useUIStore((s) => s.setSearchOpen)
  const aiPanelOpen = useUIStore((s) => s.aiPanelOpen)
  const setAiPanelOpen = useUIStore((s) => s.setAiPanelOpen)

  const navigate = useNavigate()
  const { pathname } = useLocation()
  const workspaceRoute = useMatch("/workspaces/:workspaceId/*")
  const currentWorkspaceId = workspaceRoute?.params.workspaceId

  const { data: workspaces } = useWorkspaces()
  const { data: pinned } = usePinnedCards()
  const { data: pinnedBoards } = usePinnedBoards()
  const pinnedBoardRows = (pinnedBoards ?? []).slice(0, PINNED_LIMIT)
  const pinnedCardRows = (pinned ?? []).slice(0, PINNED_LIMIT - pinnedBoardRows.length)
  const openCard = useOpenCard()
  const selectedCardId = useUIStore((s) => (s.editorPanelOpen ? s.selectedCardId : null))
  const { mutate: updateWorkspace } = useUpdateWorkspace()
  const { mutate: updateBoard } = useUpdateBoard()
  const { data: notes } = useNotes()
  const { mutate: createNote, isPending: creatingNote } = useCreateNote()
  const [allNotes, setAllNotes] = useState(false)
  const [collapsed, setCollapsed] = useState(readCollapsed)

  function toggleSection(section: Section) {
    const next = { ...collapsed, [section]: !collapsed[section] }
    setCollapsed(next)
    try {
      localStorage.setItem(SECTIONS_KEY, JSON.stringify(next))
    } catch { /* storage blocked: the choice lasts for this visit */ }
  }
  const noteRows = allNotes ? (notes ?? []) : (notes ?? []).slice(0, NOTES_LIMIT)

  function newNote() {
    createNote(undefined, { onSuccess: (note) => navigate(notePath(note.id)) })
  }

  const [expanded, setExpanded] = useState<string[]>([])
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [renaming, setRenaming] = useState<Renaming>(null)
  const dashboardActive = pathname === "/dashboard" || pathname.startsWith("/boards/")

  // Collapsed, the sidebar is an icon rail. Resting the pointer on it slides the full sidebar out over
  // the page ("peek"); it slides back when the pointer leaves, unless a menu, dialog or rename is open.
  const [peek, setPeek] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  const openTimer = useRef<number | undefined>(undefined)
  const floating = !sidebarOpen
  const busy = renaming !== null || createDialogOpen

  useEffect(() => {
    setPeek(false)
  }, [sidebarOpen, pathname])

  useEffect(() => {
    if (!peek) return
    let closeTimer: number | undefined
    const keep = (target: EventTarget | null) =>
      target instanceof Element && (!!panelRef.current?.contains(target) || !!target.closest(KEEP_PEEK))
    const held = () => busy || !!panelRef.current?.querySelector("[data-popup-open]")
    function onMove(e: PointerEvent) {
      if (keep(e.target) || held()) {
        window.clearTimeout(closeTimer)
        closeTimer = undefined
      } else if (closeTimer === undefined) {
        closeTimer = window.setTimeout(() => setPeek(false), PEEK_CLOSE_MS)
      }
    }
    function onDown(e: PointerEvent) {
      if (!keep(e.target) && !held()) setPeek(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !held()) setPeek(false)
    }
    document.addEventListener("pointermove", onMove)
    document.addEventListener("pointerdown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      window.clearTimeout(closeTimer)
      document.removeEventListener("pointermove", onMove)
      document.removeEventListener("pointerdown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [peek, busy])

  function railEnter() {
    window.clearTimeout(openTimer.current)
    openTimer.current = window.setTimeout(() => setPeek(true), PEEK_OPEN_MS)
  }

  function railLeave() {
    window.clearTimeout(openTimer.current)
  }

  // Open the workspace you are inside, so its boards are visible.
  useEffect(() => {
    if (currentWorkspaceId) {
      setExpanded((ids) => (ids.includes(currentWorkspaceId) ? ids : [...ids, currentWorkspaceId]))
    }
  }, [currentWorkspaceId])

  const detailQueries = useWorkspaceDetails(expanded)
  const detailsById = new Map<string, WorkspaceDetail | undefined>(
    expanded.map((id, i) => [id, detailQueries[i]?.data])
  )

  function toggleExpanded(id: string) {
    setExpanded((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
  }

  function handleWorkspaceDeleted(id: string) {
    setExpanded((ids) => ids.filter((x) => x !== id))
    if (pathname.startsWith(`/workspaces/${id}`)) navigate("/dashboard")
  }

  return (
    <>
      <div className={cn("relative h-screen shrink-0 transition-[width] duration-300", sidebarOpen ? "w-62" : "w-13")}>
      {floating && (
        <SidebarRail
          pathname={pathname}
          dashboardActive={dashboardActive}
          aiPanelOpen={aiPanelOpen}
          onExpand={() => setSidebarOpen(true)}
          onSearch={() => setSearchOpen(true)}
          onNavigate={navigate}
          onToggleAi={() => setAiPanelOpen(!aiPanelOpen)}
          onPointerEnter={railEnter}
          onPointerLeave={railLeave}
        />
      )}
      <aside
        ref={panelRef}
        aria-label="Sidebar"
        inert={floating && !peek}
        className={cn(
          "flex h-screen w-62 flex-col overflow-hidden border-r border-border bg-sidebar",
          floating && "fixed top-0 left-0 z-40 shadow-menu transition-transform duration-200 ease-out",
          floating && !peek && "-translate-x-full shadow-none"
        )}
      >
        <div className="flex w-62 flex-1 flex-col gap-0.5 overflow-hidden px-2.5 py-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 px-2 pt-1.5 pb-3.5">
            <FluxMark />
            <span className="flex-1 text-sm font-semibold tracking-[-0.01em] text-text">Flux</span>
            {floating ? (
              <IconButton label="Keep the sidebar open" onClick={() => setSidebarOpen(true)}>
                <PanelLeftOpen size={16} />
              </IconButton>
            ) : (
              <IconButton label="Collapse sidebar" onClick={toggleSidebar}>
                <PanelLeftClose size={16} />
              </IconButton>
            )}
          </div>

          {/* Search */}
          <button
            onClick={() => setSearchOpen(true)}
            className="mb-1.5 flex h-8 items-center gap-2.5 rounded-lg border border-border bg-surface px-2 text-left text-[13px] text-text-2 shadow-[0_1px_1px_rgba(0,0,0,0.03)] transition-colors hover:border-border-strong"
          >
            <Search size={15} aria-hidden="true" />
            <span className="flex-1">Search</span>
            <kbd className="rounded border border-border bg-sidebar px-1.5 py-px text-[11px] text-text-3">{MOD}K</kbd>
          </button>

          <NavItem
            icon={<LayoutGrid size={16} />}
            label="Dashboard"
            active={dashboardActive}
            onClick={() => navigate("/dashboard")}
          />
          <NavItem icon={<Home size={16} />} label="Home" active={pathname === "/"} onClick={() => navigate("/")} />
          <NavItem
            icon={<Sparkles size={16} />}
            label="Ask AI"
            hint={`${MOD}J`}
            active={aiPanelOpen}
            onClick={() => setAiPanelOpen(!aiPanelOpen)}
          />

          {/* Pinned boards, then cards */}
          {pinnedBoardRows.length + pinnedCardRows.length > 0 && (
            <>
              <div className="px-2 pt-4.5 pb-1.5 text-[11.5px] font-semibold tracking-[0.02em] text-text-3">Pinned</div>
              {pinnedBoardRows.map((board) => {
                const to = boardPath(board.id, board.workspace_id)
                const active = pathname === to
                return (
                  <Link
                    key={board.id}
                    to={to}
                    title={board.workspace_title ? `${board.title} · ${board.workspace_title}` : board.title}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-7.5 w-full items-center gap-2.5 rounded-md px-2 text-[13.5px] transition-colors",
                      active ? "bg-active font-medium text-text" : "text-text hover:bg-hover"
                    )}
                  >
                    <Kanban size={15} aria-hidden="true" className="shrink-0 text-text-3" />
                    <span className="truncate">{board.title}</span>
                  </Link>
                )
              })}
              {pinnedCardRows.map((card) => {
                const current = selectedCardId === card.id || pathname === notePath(card.id)
                return (
                <button
                  key={card.id}
                  onClick={() => openCard(card)}
                  title={`${card.title} · ${card.board_title ?? "Note"}`}
                  aria-current={current ? "true" : undefined}
                  className={cn(
                    "flex h-7.5 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13.5px] transition-colors",
                    current ? "bg-active font-medium text-text" : "text-text hover:bg-hover"
                  )}
                >
                  <FileText size={15} aria-hidden="true" className="shrink-0 text-text-3" />
                  <span className="truncate">{card.title}</span>
                </button>
                )
              })}
            </>
          )}

          <div className="-mx-1 flex-1 overflow-y-auto px-1">
            {/* Workspaces */}
            <div className="flex items-center justify-between px-2 pt-4.5 pb-1.5">
              <span className="flex items-center gap-0.5">
                <Link
                  to="/workspaces"
                  className="text-[11.5px] font-semibold tracking-[0.02em] text-text-3 hover:text-text-2"
                >
                  Workspaces
                </Link>
                <SectionChevron label="Workspaces" open={!collapsed.workspaces} onToggle={() => toggleSection("workspaces")} />
              </span>
              <IconButton label="New workspace" small onClick={() => setCreateDialogOpen(true)}>
                <Plus size={14} />
              </IconButton>
            </div>

            <div id="sidebar-workspaces" className={cn("flex flex-col gap-px", collapsed.workspaces && "hidden")}>
              {(workspaces ?? []).map((ws) => {
                const isOpen = expanded.includes(ws.id)
                const isCurrent = pathname === `/workspaces/${ws.id}`
                const detail = detailsById.get(ws.id)
                return (
                  <div key={ws.id}>
                    <div
                      className={cn(
                        "group flex h-7.5 items-center gap-2 rounded-md pr-1 pl-1 text-[13.5px] text-text transition-colors hover:bg-hover",
                        isCurrent && "bg-active"
                      )}
                    >
                      <button
                        aria-label={isOpen ? `Collapse ${ws.title}` : `Expand ${ws.title}`}
                        aria-expanded={isOpen}
                        onClick={() => toggleExpanded(ws.id)}
                        className="grid size-5 shrink-0 place-items-center rounded text-text-3 hover:text-text"
                      >
                        {isOpen ? <ChevronDown size={12} strokeWidth={2.4} /> : <ChevronRight size={12} strokeWidth={2.4} />}
                      </button>
                      <WorkspaceTile title={ws.title} color={ws.color} />
                      {renaming?.kind === "workspace" && renaming.id === ws.id ? (
                        <InlineRenameInput
                          value={ws.title}
                          label="Workspace name"
                          onCommit={(title) => updateWorkspace({ id: ws.id, data: { title } })}
                          onDone={() => setRenaming(null)}
                          className="h-6.5 text-[13.5px] font-medium"
                        />
                      ) : (
                        <Link to={`/workspaces/${ws.id}`} className="min-w-0 flex-1 truncate font-medium">
                          {ws.title}
                        </Link>
                      )}
                      <span className="pr-1 text-[11.5px] text-text-3 group-focus-within:hidden group-hover:hidden">
                        {ws.board_count}
                      </span>
                      <WorkspaceActions
                        workspace={ws}
                        align="start"
                        onRename={() => setRenaming({ kind: "workspace", id: ws.id })}
                        onDeleted={() => handleWorkspaceDeleted(ws.id)}
                        triggerClassName="hidden size-5.5 rounded hover:bg-active group-focus-within:grid group-hover:grid data-popup-open:grid"
                      />
                    </div>

                    {isOpen && (
                      <div className="flex flex-col gap-px py-px pl-5.5">
                        {!detail && <div className="h-7 px-2 text-[12.5px] leading-7 text-text-3">Loading…</div>}
                        {detail && detail.boards.length === 0 && (
                          <div className="h-7 px-2 text-[12.5px] leading-7 text-text-3">No boards yet</div>
                        )}
                        {detail?.boards.map((board) => {
                          const to = `/workspaces/${ws.id}/boards/${board.id}`
                          const active = pathname === to
                          const isRenaming = renaming?.kind === "board" && renaming.id === board.id
                          return (
                            <div
                              key={board.id}
                              className={cn(
                                "group/board flex h-7.5 items-center gap-2 rounded-md pr-1 pl-2 text-[13.5px] transition-colors",
                                active ? "bg-active font-medium text-text" : "text-text-2 hover:bg-hover hover:text-text"
                              )}
                            >
                              <Kanban size={15} aria-hidden="true" className="shrink-0" />
                              {isRenaming ? (
                                <InlineRenameInput
                                  value={board.title}
                                  label="Board name"
                                  onCommit={(title) => updateBoard({ id: board.id, data: { title } })}
                                  onDone={() => setRenaming(null)}
                                  className="h-6.5 text-[13.5px]"
                                />
                              ) : (
                                <Link
                                  to={to}
                                  aria-current={active ? "page" : undefined}
                                  className="min-w-0 flex-1 truncate"
                                >
                                  {board.title}
                                </Link>
                              )}
                              <BoardActions
                                board={board}
                                workspace={ws}
                                align="start"
                                onRename={() => setRenaming({ kind: "board", id: board.id })}
                                triggerClassName="hidden size-5.5 rounded hover:bg-active group-focus-within/board:grid group-hover/board:grid data-popup-open:grid"
                              />
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
              {workspaces?.length === 0 && (
                <button
                  onClick={() => setCreateDialogOpen(true)}
                  className="h-7.5 rounded-md px-2 text-left text-[13px] text-text-3 hover:bg-hover hover:text-text"
                >
                  Create a workspace
                </button>
              )}
            </div>

            {/* Notes: standalone pages on no board */}
            <div className="flex items-center justify-between px-2 pt-4.5 pb-1.5">
              <span className="flex items-center gap-0.5">
                <button
                  onClick={() => toggleSection("notes")}
                  className="text-[11.5px] font-semibold tracking-[0.02em] text-text-3 hover:text-text-2"
                >
                  Notes
                </button>
                <SectionChevron label="Notes" open={!collapsed.notes} onToggle={() => toggleSection("notes")} />
              </span>
              <IconButton label="New note" small disabled={creatingNote} onClick={newNote}>
                <Plus size={14} />
              </IconButton>
            </div>
            <div id="sidebar-notes" className={cn("flex flex-col gap-px", collapsed.notes && "hidden")}>
              {noteRows.map((note) => {
                const to = notePath(note.id)
                const active = pathname === to
                return (
                  <Link
                    key={note.id}
                    to={to}
                    title={note.title}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-7.5 w-full items-center gap-2.5 rounded-md px-2 text-[13.5px] transition-colors",
                      active ? "bg-active font-medium text-text" : "text-text-2 hover:bg-hover hover:text-text"
                    )}
                  >
                    <FileText size={15} aria-hidden="true" className="shrink-0" />
                    <span className="truncate">{note.title || "Untitled"}</span>
                  </Link>
                )
              })}
              {notes?.length === 0 && (
                <button
                  onClick={newNote}
                  disabled={creatingNote}
                  className="h-7.5 rounded-md px-2 text-left text-[13px] text-text-3 hover:bg-hover hover:text-text"
                >
                  New note
                </button>
              )}
              {(notes?.length ?? 0) > NOTES_LIMIT && (
                <button
                  onClick={() => setAllNotes((v) => !v)}
                  className="h-7 rounded-md px-2 text-left text-[12.5px] text-text-3 hover:bg-hover hover:text-text"
                >
                  {allNotes ? "Show fewer" : `Show all ${notes!.length}`}
                </button>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="mt-1 border-t border-border pt-2">
            <Link
              to="/settings"
              aria-current={pathname === "/settings" ? "page" : undefined}
              className={cn(
                "flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13px] transition-colors",
                pathname === "/settings" ? "bg-active font-medium text-text" : "text-text-2 hover:bg-hover hover:text-text"
              )}
            >
              <Settings size={15} aria-hidden="true" />
              <span className="flex-1">Settings</span>
              <span className="text-[11px] text-text-3">{MOD},</span>
            </Link>
          </div>
        </div>
      </aside>
      </div>

      <WorkspaceDialog open={createDialogOpen} onClose={() => setCreateDialogOpen(false)} />
    </>
  )
}

function NavItem({
  icon,
  label,
  hint,
  onClick,
  active,
}: {
  icon: React.ReactNode
  label: string
  hint?: string
  onClick?: () => void
  active?: boolean
}) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13.5px] transition-colors",
        active ? "bg-active font-medium text-text" : "text-text hover:bg-hover"
      )}
    >
      <span aria-hidden="true" className={cn("shrink-0", active ? "text-brand" : "text-text-2")}>
        {icon}
      </span>
      <span className="flex-1">{label}</span>
      {hint && <span className="text-[11px] text-text-3">{hint}</span>}
    </button>
  )
}

/** The collapsed sidebar: the same items at the same heights, as icons, so the peeking sidebar lines up with it. */
function SidebarRail({
  pathname,
  dashboardActive,
  aiPanelOpen,
  onExpand,
  onSearch,
  onNavigate,
  onToggleAi,
  onPointerEnter,
  onPointerLeave,
}: {
  pathname: string
  dashboardActive: boolean
  aiPanelOpen: boolean
  onExpand: () => void
  onSearch: () => void
  onNavigate: (path: string) => void
  onToggleAi: () => void
  onPointerEnter: () => void
  onPointerLeave: () => void
}) {
  return (
    <nav
      aria-label="Sidebar"
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      className="flex h-screen w-13 flex-col items-center gap-0.5 border-r border-border bg-sidebar px-2.5 py-3"
    >
      <div className="pt-1.5 pb-3.5">
        <button
          onClick={onExpand}
          aria-label="Expand sidebar"
          title="Expand sidebar"
          className="group relative grid size-7 place-items-center rounded-md transition-colors hover:bg-hover"
        >
          <FluxMark className="transition-opacity group-hover:opacity-0" />
          <PanelLeftOpen size={16} aria-hidden="true" className="absolute text-text-2 opacity-0 transition-opacity group-hover:opacity-100" />
        </button>
      </div>
      <RailButton label={`Search (${MOD}K)`} onClick={onSearch} className="mb-1.5 border border-border bg-surface">
        <Search size={15} />
      </RailButton>
      <RailButton label="Dashboard" active={dashboardActive} onClick={() => onNavigate("/dashboard")}>
        <LayoutGrid size={16} />
      </RailButton>
      <RailButton label="Home" active={pathname === "/"} onClick={() => onNavigate("/")}>
        <Home size={16} />
      </RailButton>
      <RailButton label={`Ask AI (${MOD}J)`} active={aiPanelOpen} onClick={onToggleAi}>
        <Sparkles size={16} />
      </RailButton>
      <div className="mt-auto w-full border-t border-border pt-2">
        <RailButton label={`Settings (${MOD},)`} active={pathname === "/settings"} onClick={() => onNavigate("/settings")}>
          <Settings size={15} />
        </RailButton>
      </div>
    </nav>
  )
}

function RailButton({
  label,
  active,
  onClick,
  className,
  children,
}: {
  label: string
  active?: boolean
  onClick: () => void
  className?: string
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-current={active ? "page" : undefined}
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-md transition-colors",
        active ? "bg-active text-brand" : "text-text-2 hover:bg-hover hover:text-text",
        className
      )}
    >
      {children}
    </button>
  )
}

function IconButton({
  label,
  onClick,
  children,
  small,
  disabled,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
  small?: boolean
  disabled?: boolean
}) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "grid shrink-0 place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text disabled:opacity-50",
        small ? "size-5.5" : "size-7"
      )}
    >
      {children}
    </button>
  )
}

/** Collapses or expands a sidebar section. */
function SectionChevron({ label, open, onToggle }: { label: string; open: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={`sidebar-${label.toLowerCase()}`}
      aria-label={open ? `Collapse ${label}` : `Expand ${label}`}
      title={open ? `Collapse ${label}` : `Expand ${label}`}
      className="grid size-4.5 place-items-center rounded text-text-3 transition-colors hover:bg-hover hover:text-text"
    >
      {open ? <ChevronDown size={12} strokeWidth={2.4} /> : <ChevronRight size={12} strokeWidth={2.4} />}
    </button>
  )
}
