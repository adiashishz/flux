import { useEffect } from "react"
import { Outlet, useLocation, useNavigate } from "react-router-dom"
import { Sidebar } from "./Sidebar"
import { EditorPanel } from "@/features/editor/EditorPanel"
import { AIPanel } from "@/features/ai/AIPanel"
import { SearchDialog } from "@/features/search/SearchDialog"
import { Toaster } from "@/components/common/Toaster"
import { useApplyTheme } from "@/hooks/useApplyTheme"
import { rememberLastBoard } from "@/features/settings/startPage"

export function AppLayout() {
  useApplyTheme()
  const location = useLocation()
  const navigate = useNavigate()

  // For "Open Flux to: Last board" in Settings.
  useEffect(() => rememberLastBoard(location.pathname), [location.pathname])

  // Cmd/Ctrl+, opens Settings from anywhere (listed in features/settings/shortcuts.ts).
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key === ",") {
        e.preventDefault()
        navigate("/settings")
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [navigate])

  return (
    <div className="flex h-screen overflow-hidden bg-bg text-text">
      <Sidebar />
      <div className="relative flex min-w-0 flex-1 flex-col">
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
