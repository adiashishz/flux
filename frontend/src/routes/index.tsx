import { createBrowserRouter, Navigate } from "react-router-dom"
import { AppLayout } from "@/components/layout/AppLayout"
import { BoardList } from "@/features/board/BoardList"
import { BoardView } from "@/features/board/BoardView"
import { WorkspaceList } from "@/features/workspace/WorkspaceList"
import { HomePage } from "@/features/home/HomePage"
import { DashboardPage } from "@/features/dashboard/DashboardPage"
import { SettingsPage } from "@/features/settings/SettingsPage"
import { NotePage } from "@/features/notes/NotePage"
import { StickyPage } from "@/features/sticky/StickyPage"
import { startPageLoader } from "@/features/settings/startPage"

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppLayout />,
    // Settings → General → "Open Flux to: Last board" (first load only).
    loader: startPageLoader,
    children: [
      { index: true, element: <HomePage /> },
      { path: "dashboard", element: <DashboardPage /> },
      // The old personal board list is part of the Dashboard now.
      { path: "boards", element: <Navigate to="/dashboard" replace /> },
      { path: "boards/:id", element: <BoardView /> },
      { path: "settings", element: <SettingsPage /> },
      // A standalone note (a card on no board); the EditorPanel shows it full page.
      { path: "notes/:cardId", element: <NotePage /> },
      { path: "workspaces", element: <WorkspaceList /> },
      { path: "workspaces/:workspaceId", element: <BoardList /> },
      { path: "workspaces/:workspaceId/boards/:id", element: <BoardView /> },
      // A canvas card's whiteboard. Loaded on demand: React Flow and its friends stay out of the main bundle.
      {
        path: "boards/:id/canvas/:cardId",
        lazy: async () => ({ Component: (await import("@/features/canvas/CanvasPage")).CanvasPage }),
      },
    ],
  },
  // A note stuck to the screen: the desktop app's small always-on-top window (desktop/src/stickies.ts).
  { path: "/sticky/:cardId", element: <StickyPage /> },
])
