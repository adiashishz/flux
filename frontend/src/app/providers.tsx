import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { TooltipProvider } from "@/components/ui/tooltip"
import { toast } from "@/store/toast"
import { describeMutationError } from "@/utils/mutationError"

declare module "@tanstack/react-query" {
  interface Register {
    /** silentError: the mutation shows its own error, so no toast.
     * noRetry: re-sending the same input could undo newer changes (e.g. note autosave). */
    mutationMeta: { silentError?: boolean; noRetry?: boolean }
  }
}

const queryClient: QueryClient = new QueryClient({
  // Failed saves used to be silent: every mutation error now shows a toast.
  mutationCache: new MutationCache({
    onError: (error, variables, _context, mutation) => {
      if (mutation.meta?.silentError) return
      const { message, retryable } = describeMutationError(error)
      toast.error(
        message,
        retryable && !mutation.meta?.noRetry
          ? {
              label: "Retry",
              // Re-runs the request with the same input; the cache's onSuccess invalidation runs again too.
              run: () => {
                mutation.execute(variables).catch(() => {})
              },
            }
          : undefined,
      )
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,      // 5 min — single user, data only changes when you change it
      gcTime: 10 * 60 * 1000,         // 10 min — keep in memory for smooth back-navigation
      refetchOnWindowFocus: false,     // don't re-fetch when switching tabs (common while writing)
      retry: 1,                        // fail fast, don't hammer the API on errors
    },
  },
})

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        {children}
      </TooltipProvider>
    </QueryClientProvider>
  )
}
