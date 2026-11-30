import { api } from "./api"
import type { HomeData } from "@/types"

export const getHome = () =>
  api.get<HomeData>("/home/").then(r => r.data)
