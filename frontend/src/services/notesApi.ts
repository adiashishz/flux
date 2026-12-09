import { api } from "./api"
import type { Note } from "@/types"

/** Standalone notes: cards on no board. Edited, pinned and deleted through cardsApi like any card. */
export const getNotes = () =>
  api.get<Note[]>("/notes/").then(r => r.data)

export const createNote = (title?: string) =>
  api.post<Note>("/notes/", title ? { title } : {}).then(r => r.data)
