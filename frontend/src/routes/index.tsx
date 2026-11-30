import { createBrowserRouter } from "react-router-dom"
import { AppLayout } from "@/components/layout/AppLayout"
import { BoardList } from "@/features/board/BoardList"
import { BoardView } from "@/features/board/BoardView"
import { WorkspaceList } from "@/features/workspace/WorkspaceList"
import { HomePage } from "@/features/home/HomePage"

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "boards", element: <BoardList /> },
      { path: "boards/:id", element: <BoardView /> },
      { path: "workspaces", element: <WorkspaceList /> },
      { path: "workspaces/:workspaceId", element: <BoardList /> },
      { path: "workspaces/:workspaceId/boards/:id", element: <BoardView /> },
    ],
  },
])
