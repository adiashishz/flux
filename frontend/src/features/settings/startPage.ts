import { redirect } from "react-router-dom"

/** Settings → General → "Open Flux to": Home, or the board (or canvas) you had open last. */
export type StartPage = "home" | "last-board"

const START_PAGE_KEY = "flux.startPage"
const LAST_BOARD_KEY = "flux.lastBoard"
const BOARD_PATH = /^\/(workspaces\/[^/]+\/)?boards\/[^/]+(\/canvas\/[^/]+)?\/?$/

export const isBoardPath = (path: string) => BOARD_PATH.test(path)

export function readStartPage(): StartPage {
  try {
    return localStorage.getItem(START_PAGE_KEY) === "last-board" ? "last-board" : "home"
  } catch {
    return "home"
  }
}

export function writeStartPage(page: StartPage) {
  try {
    localStorage.setItem(START_PAGE_KEY, page)
  } catch {
    // Private mode: the choice lasts for this session only.
  }
}

export function rememberLastBoard(path: string) {
  if (!isBoardPath(path)) return
  try {
    localStorage.setItem(LAST_BOARD_KEY, path)
  } catch {
    // ignore
  }
}

function readLastBoard(): string | null {
  try {
    return localStorage.getItem(LAST_BOARD_KEY)
  } catch {
    return null
  }
}

/** Where the app should go when it starts on "/", if anywhere. */
export function startRedirect(page: StartPage, lastBoard: string | null): string | null {
  return page === "last-board" && lastBoard && isBoardPath(lastBoard) ? lastBoard : null
}

let started = false

/** Loader on the root route. Only the app's first load counts, so Home stays reachable afterwards. */
export function startPageLoader({ request }: { request: Request }) {
  if (started) return null
  started = true
  if (new URL(request.url).pathname !== "/") return null
  const to = startRedirect(readStartPage(), readLastBoard())
  return to ? redirect(to) : null
}
