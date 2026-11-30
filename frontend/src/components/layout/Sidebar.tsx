import { useEffect, useRef, useState } from "react"
import { Link, useLocation, useMatch, useNavigate } from "react-router-dom"
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Home,
  Kanban,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Sun,
  Trash2,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useUIStore, type ThemePreference } from "@/store/ui"
import {
  useDeleteWorkspace,
  useUpdateWorkspace,
  useWorkspaceDetails,
  useWorkspaces,
} from "@/hooks/queries/useWorkspaces"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { CreateWorkspaceDialog } from "@/features/workspace/components/CreateWorkspaceDialog"
import { usePinnedCards } from "@/hooks/queries/useCards"
import { FluxMark } from "./FluxMark"
import { MOD_KEY as MOD } from "@/utils/platform"
import type { PinnedCard, Workspace, WorkspaceDetail } from "@/types"

const PINNED_LIMIT = 8

// Decorative initial tiles, picked by workspace id so a workspace keeps its colour.
const TILE_TONES = [
  "bg-brand-soft text-brand-ink",
  "bg-success-soft text-success",
  "bg-warning-soft text-warning-ink",
  "bg-hover text-text-2",
]

function tileTone(id: string) {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0
  return TILE_TONES[Math.abs(hash) % TILE_TONES.length]
}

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
  const setSelectedCard = useUIStore((s) => s.setSelectedCard)
  const openEditor = useUIStore((s) => s.openEditor)
  const selectedCardId = useUIStore((s) => (s.editorPanelOpen ? s.selectedCardId : null))
  const { mutate: updateWorkspace } = useUpdateWorkspace()
  const { mutate: deleteWorkspace } = useDeleteWorkspace()

  const [expanded, setExpanded] = useState<string[]>([])
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState("")
  const renameInputRef = useRef<HTMLInputElement>(null)
  const committingRef = useRef(false)
  const savedRenameValue = useRef("")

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

  function openPinned(card: PinnedCard) {
    navigate(card.workspace_id ? `/workspaces/${card.workspace_id}/boards/${card.board_id}` : `/boards/${card.board_id}`)
    setSelectedCard(card.id)
    openEditor()
  }

  function toggleExpanded(id: string) {
    setExpanded((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
  }

  function startRename(id: string, currentTitle: string) {
    committingRef.current = false
    savedRenameValue.current = currentTitle
    setRenamingId(id)
    setRenameValue(currentTitle)
    setTimeout(() => renameInputRef.current?.select(), 0)
  }

  function commitRename() {
    if (committingRef.current) return
    committingRef.current = true
    const trimmed = renameValue.trim()
    if (trimmed && renamingId && trimmed !== savedRenameValue.current) {
      updateWorkspace({ id: renamingId, data: { title: trimmed } })
    }
    setRenamingId(null)
  }

  function handleRenameKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") commitRename()
    if (e.key === "Escape") {
      committingRef.current = true
      setRenamingId(null)
    }
  }

  function handleDelete(ws: Workspace) {
    deleteWorkspace(ws.id, {
      onSuccess: () => {
        setExpanded((ids) => ids.filter((x) => x !== ws.id))
        if (pathname.startsWith(`/workspaces/${ws.id}`)) navigate("/boards")
      },
    })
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
          <NavItem
            icon={<Home size={16} />}
            label="My Boards"
            active={pathname === "/boards" || pathname.startsWith("/boards/")}
            onClick={() => navigate("/boards")}
          />

          {/* Pinned cards */}
          {pinned && pinned.length > 0 && (
            <>
              <div className="px-2 pt-4.5 pb-1.5 text-[11.5px] font-semibold tracking-[0.02em] text-text-3">Pinned</div>
              {pinned.slice(0, PINNED_LIMIT).map((card) => (
                <button
                  key={card.id}
                  onClick={() => openPinned(card)}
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
                      <span
                        aria-hidden="true"
                        className={cn("grid size-4.5 shrink-0 place-items-center rounded-[5px] text-[10.5px] font-bold", tileTone(ws.id))}
                      >
                        {ws.title.charAt(0).toUpperCase()}
                      </span>
                      {renamingId === ws.id ? (
                        <input
                          ref={renameInputRef}
                          value={renameValue}
                          aria-label="Workspace name"
                          onChange={(e) => setRenameValue(e.target.value)}
                          onBlur={commitRename}
                          onKeyDown={handleRenameKeyDown}
                          className="min-w-0 flex-1 rounded bg-surface px-1 text-[13.5px] outline-none ring-1 ring-brand"
                        />
                      ) : (
                        <Link to={`/workspaces/${ws.id}`} className="min-w-0 flex-1 truncate font-medium">
                          {ws.title}
                        </Link>
                      )}
                      <span className="text-[11.5px] text-text-3 group-hover:hidden">{ws.board_count}</span>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          aria-label={`${ws.title} options`}
                          className="hidden size-5.5 shrink-0 place-items-center rounded text-text-3 hover:bg-active hover:text-text group-hover:grid data-popup-open:grid"
                        >
                          <MoreHorizontal size={14} />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-36">
                          <DropdownMenuItem onClick={() => startRename(ws.id, ws.title)}>
                            <Pencil /> Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem variant="destructive" onClick={() => handleDelete(ws)}>
                            <Trash2 /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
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
                          return (
                            <Link
                              key={board.id}
                              to={to}
                              aria-current={active ? "page" : undefined}
                              className={cn(
                                "flex h-7.5 items-center gap-2 rounded-md px-2 text-[13.5px] transition-colors",
                                active ? "bg-active font-medium text-text" : "text-text-2 hover:bg-hover hover:text-text"
                              )}
                            >
                              <Kanban size={15} aria-hidden="true" className="shrink-0" />
                              <span className="truncate">{board.title}</span>
                            </Link>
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

      <CreateWorkspaceDialog open={createDialogOpen} onClose={() => setCreateDialogOpen(false)} />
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
