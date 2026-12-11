import { toLocalDateString } from "./utils"

export interface PayCycle {
  // First and last day, as YYYY-MM-DD
  from: string
  to: string
}

// The day in a month, moved to the last day of shorter months, as the backend
// does for billing days of the 29th to 31st
function dayInMonth(year: number, month: number, day: number): Date {
  const lastDay = new Date(year, month + 1, 0).getDate()
  return new Date(year, month, Math.min(day, lastDay))
}

// The pay cycle `offset` cycles from the current one (-1 is last month's),
// matching CycleBounds in core/db/db_cycles.go
export function payCycle(billingCycleDay: number, offset: number, today = new Date()): PayCycle {
  let start = dayInMonth(today.getFullYear(), today.getMonth(), billingCycleDay)
  const monthShift = (today < start ? -1 : 0) + offset
  start = dayInMonth(today.getFullYear(), today.getMonth() + monthShift, billingCycleDay)
  const nextStart = dayInMonth(start.getFullYear(), start.getMonth() + 1, billingCycleDay)
  const end = new Date(nextStart.getFullYear(), nextStart.getMonth(), nextStart.getDate() - 1)
  return { from: toLocalDateString(start), to: toLocalDateString(end) }
}

// "1 Dec – 31 Dec 2026", or with both years when the cycle spans New Year
export function formatPayCycle(cycle: PayCycle): string {
  const from = new Date(`${cycle.from}T00:00:00`)
  const to = new Date(`${cycle.to}T00:00:00`)
  const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" })
  const full = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })
  const start = from.getFullYear() === to.getFullYear() ? dayMonth.format(from) : full.format(from)
  return `${start} – ${full.format(to)}`
}
