import { useEffect } from "react"
import { useUIStore } from "@/store/ui"

const DARK_QUERY = "(prefers-color-scheme: dark)"

/** Puts the resolved theme on <html data-theme>, following the OS while the preference is "system". */
export function useApplyTheme() {
  const theme = useUIStore((s) => s.theme)

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY)
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches)
      document.documentElement.dataset.theme = dark ? "dark" : "light"
    }
    apply()
    if (theme !== "system") return
    media.addEventListener("change", apply)
    return () => media.removeEventListener("change", apply)
  }, [theme])
}
