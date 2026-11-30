import { addDays, parseISODate, toISODate } from "@/utils/dueDate"
import type { HomeCard, HomeSummary } from "@/types"

export interface DayGroup {
  key: string
  label: string
  /** Short date under the label ("Nov 26"); empty for the Overdue group. */
  date: string
  tone: "overdue" | "today" | "normal"
  cards: HomeCard[]
}

/** Cards due this week, grouped: Overdue first, then Today, Tomorrow and each weekday in order. */
export function groupThisWeek(cards: HomeCard[], today: Date): DayGroup[] {
  const todayKey = toISODate(today)
  const tomorrowKey = toISODate(addDays(today, 1))
  const overdue: HomeCard[] = []
  const byDay = new Map<string, HomeCard[]>()

  for (const card of cards) {
    if (!card.due_date) continue
    if (card.due_date < todayKey) overdue.push(card)
    else byDay.set(card.due_date, [...(byDay.get(card.due_date) ?? []), card])
  }

  const groups: DayGroup[] = []
  if (overdue.length) groups.push({ key: "overdue", label: "Overdue", date: "", tone: "overdue", cards: overdue })
  for (const key of [...byDay.keys()].sort()) {
    const day = parseISODate(key)!
    const label = key === todayKey ? "Today" : key === tomorrowKey ? "Tomorrow" : day.toLocaleDateString("en-US", { weekday: "long" })
    groups.push({
      key,
      label,
      date: day.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      tone: key === todayKey ? "today" : "normal",
      cards: byDay.get(key)!,
    })
  }
  return groups
}

export interface SummaryPart {
  text: string
  emphasis?: "strong" | "warning"
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "You have 14 open cards, 1 overdue, 2 due today, and 2 that haven't moved in over two weeks." */
export function summarySentence(summary: HomeSummary): SummaryPart[] {
  if (summary.open_cards === 0) return [{ text: "Nothing open — enjoy the quiet." }]

  const parts: SummaryPart[][] = []
  parts.push([{ text: "You have " }, { text: plural(summary.open_cards, "open card", "open cards"), emphasis: "strong" }])
  if (summary.overdue > 0) parts.push([{ text: `${summary.overdue} overdue`, emphasis: "warning" }])
  if (summary.due_today > 0) parts.push([{ text: `${summary.due_today} due today`, emphasis: "strong" }])
  if (summary.quiet > 0) {
    parts.push([
      { text: plural(summary.quiet, "that hasn't moved", "that haven't moved"), emphasis: "warning" },
      { text: " in over two weeks" },
    ])
  }

  const out: SummaryPart[] = []
  parts.forEach((part, i) => {
    if (i > 0) out.push({ text: i === parts.length - 1 ? (parts.length > 2 ? ", and " : " and ") : ", " })
    out.push(...part)
  })
  out.push({ text: "." })
  return out
}

/** "Good morning" / "Good afternoon" / "Good evening" for the local hour. */
export function greeting(now: Date): string {
  const hour = now.getHours()
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}
