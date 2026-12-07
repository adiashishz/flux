import { cn } from "@/lib/utils"

/**
 * The Flux mark: "Night crystal", a glowing wave on a near-black tile. The same tile in light and dark mode.
 * Two drawings from public/: favicon.svg has heavier strokes for 32px and below, logo.svg is the full one.
 * An <img> rather than inline SVG, so several marks on one page don't share gradient and filter ids.
 */
export function FluxMark({ size = 26, className }: { size?: number; className?: string }) {
  return (
    <img
      src={size <= 32 ? "/favicon.svg" : "/logo.svg"}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn("shrink-0 select-none", className)}
    />
  )
}
