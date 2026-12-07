import { create } from "zustand"

export type ThemePreference = "system" | "light" | "dark"
export type EditorMode = "peek" | "focus"

export const THEME_STORAGE_KEY = "flux.theme"

function readTheme(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    if (stored === "light" || stored === "dark" || stored === "system") return stored
  } catch { /* storage blocked */ }
  return "system"
}

function writeTheme(theme: ThemePreference) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch { /* storage blocked */ }
}

interface UIState {
  selectedCardId: string | null
  editorPanelOpen: boolean
  editorMode: EditorMode
  sidebarOpen: boolean
  searchOpen: boolean
  aiPanelOpen: boolean
  aiPendingPrompt: string | null
  isDragging: boolean
  theme: ThemePreference
  setSelectedCard: (id: string | null) => void
  openEditor: () => void
  closeEditor: () => void
  setEditorMode: (mode: EditorMode) => void
  toggleSidebar: () => void
  setSidebarOpen: (open: boolean) => void
  setSearchOpen: (open: boolean) => void
  setAiPanelOpen: (open: boolean) => void
  askAi: (prompt: string) => void
  clearAiPendingPrompt: () => void
  setDragging: (dragging: boolean) => void
  setTheme: (theme: ThemePreference) => void
}

/** How many times a card has been opened. Not state (nothing renders from it): the note panel reads it to
 *  tell a click that opened a card, which keeps the panel, from a click elsewhere, which closes it. */
let editorOpens = 0
export const editorOpenCount = () => editorOpens

export const useUIStore = create<UIState>((set) => ({
  selectedCardId: null,
  editorPanelOpen: false,
  editorMode: "peek",
  sidebarOpen: true,
  searchOpen: false,
  aiPanelOpen: false,
  aiPendingPrompt: null,
  isDragging: false,
  theme: readTheme(),
  setSelectedCard: (id) => set({ selectedCardId: id }),
  openEditor: () => {
    editorOpens += 1
    set({ editorPanelOpen: true, aiPanelOpen: false })
  },
  closeEditor: () => set({ editorPanelOpen: false, selectedCardId: null, editorMode: "peek" }),
  setEditorMode: (mode) => set({ editorMode: mode }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setSearchOpen: (open) => set({ searchOpen: open }),
  setAiPanelOpen: (open) =>
    set(open ? { aiPanelOpen: true, editorPanelOpen: false, editorMode: "peek" } : { aiPanelOpen: false }),
  askAi: (prompt) =>
    set({ aiPendingPrompt: prompt, aiPanelOpen: true, editorPanelOpen: false, editorMode: "peek", searchOpen: false }),
  clearAiPendingPrompt: () => set({ aiPendingPrompt: null }),
  setDragging: (dragging) => set({ isDragging: dragging }),
  setTheme: (theme) => {
    writeTheme(theme)
    set({ theme })
  },
}))
