import { api } from "./api"
import type { Tag, TagColor } from "@/types"

export const getTags = () => api.get<Tag[]>("/tags/").then(r => r.data)

export const createTag = (data: { name: string; color?: TagColor }) =>
  api.post<Tag>("/tags/", data).then(r => r.data)

export const updateTag = (id: string, data: Partial<Pick<Tag, "name" | "color">>) =>
  api.patch<Tag>(`/tags/${id}/`, data).then(r => r.data)

export const deleteTag = (id: string) => api.delete(`/tags/${id}/`).then(r => r.data)
