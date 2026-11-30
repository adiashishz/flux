/** Due dates are calendar days ("YYYY-MM-DD"), always read in local time — never via UTC. */

export type DueTone = "overdue" | "today" | "soon" | "later"

export interface DueStatus {
  label: string
  tone: DueTone
}

const DAY_MS = 86_400_000

export function parseISODate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Number.isNaN(date.getTime()) ? null : date
}

export function toISODate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function addDays(date: Date, days: number): Date {
  const d = startOfDay(date)
  d.setDate(d.getDate() + days)
  return d
}

/** The Monday after today (a week away if today is Monday). */
export function nextMonday(today: Date): Date {
  const daysUntil = ((8 - today.getDay()) % 7) || 7
  return addDays(today, daysUntil)
}

function shortDate(date: Date, today: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== today.getFullYear() ? { year: "numeric" } : {}),
  })
}

/** How a due date reads on a card: "Today", "Tomorrow", "Fri", "Dec 2", with a colour tone. */
export function dueStatus(value: string, today: Date = new Date()): DueStatus | null {
  const date = parseISODate(value)
  if (!date) return null
  const days = Math.round((date.getTime() - startOfDay(today).getTime()) / DAY_MS)
  if (days < 0) return { label: shortDate(date, today), tone: "overdue" }
  if (days === 0) return { label: "Today", tone: "today" }
  if (days === 1) return { label: "Tomorrow", tone: "soon" }
  if (days < 7) return { label: date.toLocaleDateString("en-US", { weekday: "short" }), tone: "soon" }
  return { label: shortDate(date, today), tone: "later" }
}

/** Long form for screen readers and tooltips, e.g. "Due Friday, December 4" or "Overdue since …". */
export function dueDescription(value: string, today: Date = new Date()): string {
  const date = parseISODate(value)
  const status = dueStatus(value, today)
  if (!date || !status) return ""
  const long = date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
  return status.tone === "overdue" ? `Overdue since ${long}` : `Due ${long}`
}
