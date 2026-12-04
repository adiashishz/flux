import { create } from "zustand"

/** Toasts are UI state, kept apart from store/ui.ts. Success toasts hide after 5s; errors stay until dismissed. */

export type ToastKind = "success" | "error"

export interface ToastAction {
  label: string
  run: () => void
}

export interface Toast {
  id: number
  kind: ToastKind
  message: string
  action?: ToastAction
}

interface ToastState {
  toasts: Toast[]
  show: (kind: ToastKind, message: string, action?: ToastAction) => number
  dismiss: (id: number) => void
}

export const SUCCESS_TOAST_MS = 5000
const MAX_TOASTS = 3

let nextId = 1

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  show: (kind, message, action) => {
    // The same error twice (e.g. several saves failing at once) shows once.
    const same = get().toasts.find((t) => t.kind === kind && t.message === message)
    if (same) get().dismiss(same.id)
    const id = nextId++
    set((s) => ({ toasts: [...s.toasts, { id, kind, message, action }].slice(-MAX_TOASTS) }))
    if (kind === "success") setTimeout(() => get().dismiss(id), SUCCESS_TOAST_MS)
    return id
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

export const toast = {
  success: (message: string, action?: ToastAction) => useToastStore.getState().show("success", message, action),
  error: (message: string, action?: ToastAction) => useToastStore.getState().show("error", message, action),
  dismiss: (id: number) => useToastStore.getState().dismiss(id),
}
