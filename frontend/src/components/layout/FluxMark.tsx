import { cn } from "@/lib/utils"

/** The Flux wave mark. Uses theme tokens, so it inverts in dark mode. */
export function FluxMark({ size = 26, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true" className={cn("shrink-0", className)}>
      <rect width="26" height="26" rx="7" className="fill-ink" />
      <path
        d="M7 16c2.6 0 3.2-6.5 6-6.5s3.4 6.5 6 6.5"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-on-ink"
      />
    </svg>
  )
}
