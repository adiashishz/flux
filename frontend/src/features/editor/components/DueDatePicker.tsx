import { useState } from "react"
import { CalendarDays, X } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { DUE_TONE_CLASSES } from "@/features/card/components/DueChip"
import { cn } from "@/lib/utils"
import { addDays, dueDescription, dueStatus, nextMonday, parseISODate, toISODate } from "@/utils/dueDate"

interface DueDatePickerProps {
  /** "YYYY-MM-DD" or null */
  value: string | null
  onChange: (value: string | null) => void
  /** Optional control, so the / menu can open the picker. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

/** The note's Due row: a chip that opens quick picks and a month calendar. */
export function DueDatePicker({ value, onChange, open: openProp, onOpenChange }: DueDatePickerProps) {
  const [openState, setOpenState] = useState(false)
  const open = openProp ?? openState
  const setOpen = (next: boolean) => {
    setOpenState(next)
    onOpenChange?.(next)
  }
  const status = value ? dueStatus(value) : null
  const selected = value ? parseISODate(value) ?? undefined : undefined
  const today = new Date()

  function pick(date: Date | null) {
    onChange(date ? toISODate(date) : null)
    setOpen(false)
  }

  const quickPicks = [
    { label: "Today", date: addDays(today, 0) },
    { label: "Tomorrow", date: addDays(today, 1) },
    { label: "Next Monday", date: nextMonday(today) },
  ]

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={value ? `${dueDescription(value)}. Change due date` : "Set due date"}
            className={cn(
              "inline-flex h-6.5 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium transition-opacity hover:opacity-85",
              status ? DUE_TONE_CLASSES[status.tone] : "text-text-3 hover:bg-hover hover:text-text hover:opacity-100"
            )}
          />
        }
      >
        {status ? (
          <>
            {status.label === "Today" || status.label === "Tomorrow"
              ? `${status.label}, ${selected?.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
              : selected?.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
          </>
        ) : (
          <>
            <CalendarDays size={13} aria-hidden="true" /> Set due date
          </>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto gap-0 p-0">
        <div className="flex flex-wrap gap-1 border-b border-border-subtle p-2">
          {quickPicks.map(({ label, date }) => (
            <button
              key={label}
              type="button"
              onClick={() => pick(date)}
              className="h-7 rounded-md border border-border px-2.5 text-[12.5px] text-text transition-colors hover:bg-hover"
            >
              {label}
            </button>
          ))}
        </div>
        <Calendar
          mode="single"
          weekStartsOn={1}
          selected={selected}
          defaultMonth={selected ?? today}
          onSelect={(date) => pick(date ?? null)}
        />
        {value && (
          <div className="border-t border-border-subtle p-1.5">
            <button
              type="button"
              onClick={() => pick(null)}
              className="flex h-7.5 w-full items-center gap-2 rounded-md px-2 text-[13px] text-text-2 transition-colors hover:bg-hover hover:text-text"
            >
              <X size={14} aria-hidden="true" /> Clear due date
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
