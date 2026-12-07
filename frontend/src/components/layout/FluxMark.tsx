import { cn } from "@/lib/utils"

/**
 * The Flux "Lift" mark: the wave with its crest lifted off as a dot. Uses theme tokens, so the tile
 * inverts in dark mode. Small sizes get heavier strokes so the mark doesn't thin out.
 */
export function FluxMark({ size = 26, className }: { size?: number; className?: string }) {
  const [stroke, dot] = size <= 20 ? [7.5, 5.6] : size <= 36 ? [6.5, 5] : size <= 52 ? [6, 4.8] : [5.5, 4.6]
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className={cn("shrink-0", className)}>
      <rect width="64" height="64" rx="15" className="fill-ink" />
      <g fill="none" strokeWidth={stroke} strokeLinecap="round" className="stroke-on-ink">
        <path d="M15 42C21 42 23.2 31 26.4 26.6" />
        <path d="M49 42C43 42 40.8 31 37.6 26.6" />
      </g>
      <circle cx="32" cy="20.5" r={dot} style={{ fill: "var(--color-mark-dot)" }} />
    </svg>
  )
}
