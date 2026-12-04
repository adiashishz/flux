import { Check, CircleAlert, X } from "lucide-react"
import { useToastStore } from "@/store/toast"

/** Bottom-centre stack of dark toasts. Mounted once in AppLayout. */
export function Toaster() {
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex flex-col items-center gap-2.5 px-4"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === "error" ? "alert" : "status"}
          className="pointer-events-auto flex h-[46px] max-w-[min(480px,100%)] animate-in items-center gap-3 rounded-xl bg-ink pr-2 pl-4 text-[13.5px] text-on-ink shadow-toast duration-150 fade-in-0 slide-in-from-bottom-2"
        >
          {t.kind === "success" ? (
            <Check size={15} strokeWidth={2.2} className="shrink-0 text-toast-success" aria-hidden="true" />
          ) : (
            <CircleAlert size={15} strokeWidth={2} className="shrink-0 text-toast-error" aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1 truncate">{t.message}</span>
          {t.action && (
            <button
              onClick={() => {
                t.action!.run()
                dismiss(t.id)
              }}
              className="h-[30px] shrink-0 rounded-[7px] bg-on-ink/10 px-2.5 text-[13px] font-medium transition-colors hover:bg-on-ink/20"
            >
              {t.action.label}
            </button>
          )}
          <button
            onClick={() => dismiss(t.id)}
            aria-label="Dismiss"
            className="grid size-[30px] shrink-0 place-items-center rounded-[7px] text-on-ink/60 transition-colors hover:bg-on-ink/10 hover:text-on-ink"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
