import { api } from "./api"
import type { Health } from "@/types"

export const getHealth = () => api.get<Health>(`/health/`).then(r => r.data)
