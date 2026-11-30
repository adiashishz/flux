import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { Plus, FolderOpen } from "lucide-react"
import { CreateWorkspaceDialog } from "./components/CreateWorkspaceDialog"
import { useWorkspaces } from "@/hooks/queries/useWorkspaces"
import { useUIStore } from "@/store/ui"
import { cn } from "@/utils/cn"
import relativeTime from "@/utils/relativeTime"
import { usePageTitle } from "@/hooks/usePageTitle"

export function WorkspaceList() {
  const navigate = useNavigate()
  const [dialogOpen, setDialogOpen] = useState(false)
  const sidebarOpen = useUIStore((s) => s.sidebarOpen)
  const { data: workspaces, isLoading } = useWorkspaces()
  usePageTitle("Workspaces")

  return (
    <div className="flex h-full flex-col bg-bg">
      <div className="flex-1 overflow-y-auto">
        <div className={cn("mx-auto w-full max-w-[1120px] pt-14 pb-16", sidebarOpen ? "px-10" : "px-16")}>
          <header className="mb-7 flex flex-wrap items-end gap-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <h1 className="text-[34px] leading-[1.15] font-[650] tracking-[-0.028em] text-text">Workspaces</h1>
              <p className="text-[15px] text-text-2">Group related boards together.</p>
            </div>
            <button
              onClick={() => setDialogOpen(true)}
              className="flex h-8 items-center gap-1.5 rounded-lg bg-ink px-3 text-[13px] font-medium text-on-ink shadow-[0_1px_2px_rgba(0,0,0,0.12)] transition-opacity hover:opacity-90"
            >
              <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
              New workspace
            </button>
          </header>

          {isLoading ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-32 animate-pulse rounded-[14px] border border-border bg-surface" />
              ))}
            </div>
          ) : workspaces?.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-[14px] border border-dashed border-border-strong px-6 py-14 text-center">
              <p className="text-[15px] font-medium text-text">No workspaces yet</p>
              <button
                onClick={() => setDialogOpen(true)}
                className="flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-[13px] font-medium text-text hover:bg-hover"
              >
                <Plus size={14} aria-hidden="true" /> Create a workspace
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
              {(workspaces ?? []).map((ws) => (
                <button
                  key={ws.id}
                  onClick={() => navigate(`/workspaces/${ws.id}`)}
                  className="flex h-32 flex-col items-start gap-3 rounded-[14px] border border-border bg-surface p-4 text-left shadow-[0_1px_2px_rgba(28,28,26,0.04)] transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-md"
                >
                  <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand">
                    <FolderOpen size={16} />
                  </span>
                  <div className="mt-auto">
                    <p className="mb-0.5 text-sm font-[550] text-text">{ws.title}</p>
                    <p className="text-xs text-text-3">
                      {ws.board_count} {ws.board_count === 1 ? "board" : "boards"} · Updated {relativeTime(ws.updated_at)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <CreateWorkspaceDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </div>
  )
}
