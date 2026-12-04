import { Outlet } from "react-router-dom"
import { PanelLeftOpen } from "lucide-react"
import { Sidebar } from "./Sidebar"
import { EditorPanel } from "@/features/editor/EditorPanel"
import { AIPanel } from "@/features/ai/AIPanel"
import { SearchDialog } from "@/features/search/SearchDialog"
import { Toaster } from "@/components/common/Toaster"
import { useUIStore } from "@/store/ui"
import { useApplyTheme } from "@/hooks/useApplyTheme"

export function AppLayout() {
  const sidebarOpen = useUIStore((s) => s.sidebarOpen)
  const toggleSidebar = useUIStore((s) => s.toggleSidebar)
  useApplyTheme()

  return (
    <div className="flex h-screen overflow-hidden bg-bg text-text">
      <Sidebar />
      <div className="relative flex min-w-0 flex-1 flex-col">
        {!sidebarOpen && (
          <button
            onClick={toggleSidebar}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="absolute top-2.5 left-3 z-10 grid size-7 place-items-center rounded-md text-text-3 transition-colors hover:bg-hover hover:text-text"
          >
            <PanelLeftOpen size={16} />
          </button>
        )}
        <main className="flex-1 overflow-hidden">
          <Outlet />
        </main>
      </div>
      {/* The note floats over the board (no scrim), so the board stays usable while it's open. */}
      <EditorPanel />
      <AIPanel />
      <SearchDialog />
      <Toaster />
    </div>
  )
}
