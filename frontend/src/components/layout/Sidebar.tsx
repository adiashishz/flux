import { useEffect, useState } from "react"
import { Link, useLocation, useMatch, useNavigate } from "react-router-dom"
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Home,
  Kanban,
  LayoutGrid,
  Monitor,
  Moon,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useUIStore, type ThemePreference } from "@/store/ui"
import { useUpdateWorkspace, useWorkspaceDetails, useWorkspaces } from "@/hooks/queries/useWorkspaces"
import { usePinnedBoards, useUpdateBoard } from "@/hooks/queries/useBoards"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { WorkspaceDialog } from "@/features/workspace/components/WorkspaceDialog"
import { SettingsDialog } from "@/features/settings/SettingsDialog"
import { isDesktop } from "@/services/desktopApi"
import { WorkspaceActions } from "@/features/workspace/components/WorkspaceActions"
import { BoardActions } from "@/features/board/components/BoardActions"
import { WorkspaceTile } from "@/components/common/WorkspaceTile"
import { InlineRenameInput } from "@/components/common/InlineRenameInput"
import { usePinnedCards } from "@/hooks/queries/useCards"
import { FluxMark } from "./FluxMark"
import { MOD_KEY as MOD } from "@/utils/platform"
import { boardPath, useOpenCard } from "@/hooks/useOpenCard"
import type { WorkspaceDetail } from "@/types"

/** Pinned boards and cards share this many rows. */
const PINNED_LIMIT = 8

/** What is being renamed in place: a workspace row or a board row. */
type Renaming = { kind: "workspace" | "board"; id: string } | null

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
]


export function Sidebar() {
  const sidebarOpen = useUIStore((s) => s.sidebarOpen)
  const toggleSidebar = useUIStore((s) => s.toggleSidebar)
  const setSearchOpen = useUIStore((s) => s.setSearchOpen)
  const aiPanelOpen = useUIStore((s) => s.aiPanelOpen)
  const setAiPanelOpen = useUIStore((s) => s.setAiPanelOpen)
  const theme = useUIStore((s) => s.theme)
  const setTheme = useUIStore((s) => s.setTheme)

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

  const [expanded, setExpanded] = useState<string[]>([])
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [renaming, setRenaming] = useState<Renaming>(null)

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

  const ThemeIcon = THEME_OPTIONS.find((o) => o.value === theme)?.icon ?? Monitor

  return (
    <>
      <aside
        aria-label="Sidebar"
        className={cn(
          "flex h-screen shrink-0 flex-col overflow-hidden border-r border-border bg-sidebar transition-[width] duration-300",
          sidebarOpen ? "w-62" : "w-0 border-r-0"
        )}
      >
        <div className="flex w-62 flex-1 flex-col gap-0.5 overflow-hidden px-2.5 py-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 px-2 pt-1.5 pb-3.5">
            <FluxMark />
            <span className="flex-1 text-sm font-semibold tracking-[-0.01em] text-text">Flux</span>
            <IconButton label="Collapse sidebar" onClick={toggleSidebar}>
              <PanelLeftClose size={16} />
            </IconButton>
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
            icon={<Sparkles size={16} />}
            label="Ask AI"
            hint={`${MOD}J`}
            active={aiPanelOpen}
            onClick={() => setAiPanelOpen(!aiPanelOpen)}
          />
          <NavItem icon={<Home size={16} />} label="Home" active={pathname === "/"} onClick={() => navigate("/")} />
          <NavItem
            icon={<LayoutGrid size={16} />}
            label="Dashboard"
            active={pathname === "/dashboard" || pathname.startsWith("/boards/")}
            onClick={() => navigate("/dashboard")}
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
              {pinnedCardRows.map((card) => (
                <button
                  key={card.id}
                  onClick={() => openCard(card)}
                  title={`${card.title} · ${card.board_title}`}
                  aria-current={selectedCardId === card.id ? "true" : undefined}
                  className={cn(
                    "flex h-7.5 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13.5px] transition-colors",
                    selectedCardId === card.id ? "bg-active font-medium text-text" : "text-text hover:bg-hover"
                  )}
                >
                  <FileText size={15} aria-hidden="true" className="shrink-0 text-text-3" />
                  <span className="truncate">{card.title}</span>
                </button>
              ))}
            </>
          )}

          {/* Workspaces */}
          <div className="flex items-center justify-between px-2 pt-4.5 pb-1.5">
            <Link
              to="/workspaces"
              className="text-[11.5px] font-semibold tracking-[0.02em] text-text-3 hover:text-text-2"
            >
              Workspaces
            </Link>
            <IconButton label="New workspace" small onClick={() => setCreateDialogOpen(true)}>
              <Plus size={14} />
            </IconButton>
          </div>

          <div className="-mx-1 flex-1 overflow-y-auto px-1">
            <div className="flex flex-col gap-px">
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
          </div>

          {/* Footer */}
          <div className="mt-1 border-t border-border pt-2">
            {isDesktop() && (
              <button
                onClick={() => setSettingsOpen(true)}
                className="flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13px] text-text-2 transition-colors hover:bg-hover hover:text-text"
              >
                <Settings size={15} aria-hidden="true" />
                <span className="flex-1">Settings</span>
              </button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger className="flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13px] text-text-2 transition-colors hover:bg-hover hover:text-text">
                <ThemeIcon size={15} aria-hidden="true" />
                <span className="flex-1">Appearance</span>
                <span className="text-[12px] text-text-3">{THEME_OPTIONS.find((o) => o.value === theme)?.label}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-44">
                <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as ThemePreference)}>
                  {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
                    <DropdownMenuRadioItem key={value} value={value}>
                      <Icon /> {label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </aside>

      <WorkspaceDialog open={createDialogOpen} onClose={() => setCreateDialogOpen(false)} />
      {isDesktop() && <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />}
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

function IconButton({
  label,
  onClick,
  children,
  small,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
  small?: boolean
}) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "grid shrink-0 place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text",
        small ? "size-5.5" : "size-7"
      )}
    >
      {children}
    </button>
  )
}
