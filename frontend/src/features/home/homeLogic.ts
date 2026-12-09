const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "12 boards across 3 workspaces and your personal space" */
export function boardsSubtitle(totals: { boards: number; workspaces: number }, hasPersonal: boolean): string {
  const boards = plural(totals.boards, "board", "boards")
  if (totals.workspaces === 0) return hasPersonal ? `${boards} in your personal space` : boards
  const workspaces = plural(totals.workspaces, "workspace", "workspaces")
  return `${boards} across ${workspaces}${hasPersonal ? " and your personal space" : ""}`
}

/** Home's subtitle: the boards line, then the notes ("19 boards across 5 workspaces · 3 notes"). */
export function homeSubtitle(boards: { workspace_id: string | null }[], noteCount: number): string {
  const workspaces = new Set(boards.map((b) => b.workspace_id).filter(Boolean)).size
  const line = boardsSubtitle({ boards: boards.length, workspaces }, boards.some((b) => !b.workspace_id))
  return noteCount > 0 ? `${line} · ${plural(noteCount, "note", "notes")}` : line
}
