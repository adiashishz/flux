import axios from "axios"

export const CONNECTION_ERROR = "Couldn't save. Check your connection."

/** How a failed save is told to the user. Network and server failures can be retried; a rejected
 * change (4xx) shows the server's reason, since retrying it would fail the same way. */
export function describeMutationError(error: unknown): { message: string; retryable: boolean } {
  if (!axios.isAxiosError(error) || !error.response) return { message: CONNECTION_ERROR, retryable: true }
  const { status, data } = error.response
  if (status >= 500) return { message: CONNECTION_ERROR, retryable: true }
  return { message: firstReason(data) ?? "Couldn't save that change.", retryable: false }
}

/** DRF errors look like {"detail": "..."} or {"field": ["..."]}. */
function firstReason(data: unknown): string | null {
  if (!data || typeof data !== "object") return null
  const record = data as Record<string, unknown>
  if (typeof record.detail === "string") return record.detail
  for (const value of Object.values(record)) {
    if (typeof value === "string") return value
    if (Array.isArray(value) && typeof value[0] === "string") return value[0]
  }
  return null
}
