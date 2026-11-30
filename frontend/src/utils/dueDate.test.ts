import { describe, expect, it } from "vitest"
import { addDays, dueDescription, dueStatus, nextMonday, parseISODate, toISODate } from "./dueDate"

// Thursday, November 26 2026, mid-afternoon
const today = new Date(2026, 10, 26, 15, 30)

describe("dueStatus", () => {
  it("buckets dates relative to today", () => {
    expect(dueStatus("2026-11-24", today)).toEqual({ label: "Nov 24", tone: "overdue" })
    expect(dueStatus("2026-11-26", today)).toEqual({ label: "Today", tone: "today" })
    expect(dueStatus("2026-11-27", today)).toEqual({ label: "Tomorrow", tone: "soon" })
    expect(dueStatus("2026-12-02", today)).toEqual({ label: "Wed", tone: "soon" })
    expect(dueStatus("2026-12-03", today)).toEqual({ label: "Dec 3", tone: "later" })
  })

  it("adds the year when the date is in another year", () => {
    expect(dueStatus("2027-01-15", today)).toEqual({ label: "Jan 15, 2027", tone: "later" })
    expect(dueStatus("2025-12-31", today)?.label).toBe("Dec 31, 2025")
  })

  it("treats the date as a local calendar day, not UTC midnight", () => {
    // new Date("2026-11-26") would be UTC midnight and could land on the 25th west of UTC.
    expect(parseISODate("2026-11-26")?.getDate()).toBe(26)
    const lateEvening = new Date(2026, 10, 26, 23, 59)
    expect(dueStatus("2026-11-26", lateEvening)?.tone).toBe("today")
  })

  it("ignores malformed values", () => {
    expect(dueStatus("next friday", today)).toBeNull()
    expect(dueStatus("", today)).toBeNull()
  })
})

describe("date helpers", () => {
  it("round-trips ISO dates and steps across month ends", () => {
    expect(toISODate(parseISODate("2026-02-28")!)).toBe("2026-02-28")
    expect(toISODate(addDays(new Date(2026, 1, 28), 1))).toBe("2026-03-01")
  })

  it("finds the next Monday, a full week away on a Monday", () => {
    expect(toISODate(nextMonday(today))).toBe("2026-11-30")
    expect(toISODate(nextMonday(new Date(2026, 10, 30)))).toBe("2026-12-07")
  })

  it("describes due dates for screen readers", () => {
    expect(dueDescription("2026-11-27", today)).toBe("Due Friday, November 27")
    expect(dueDescription("2026-11-20", today)).toBe("Overdue since Friday, November 20")
  })
})
