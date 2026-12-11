import { toLocalDateString } from "./utils"

interface DatedAmount {
  date: string
  amount: string
  type: "income" | "expense"
}

export interface DayGroup<T extends DatedAmount> {
  // YYYY-MM-DD
  date: string
  transactions: T[]
  spent: number
  received: number
}

// Groups transactions by day, keeping their order, with each day's totals
export function groupByDay<T extends DatedAmount>(transactions: T[]): DayGroup<T>[] {
  const groups: DayGroup<T>[] = []
  for (const transaction of transactions) {
    const date = transaction.date.slice(0, 10)
    let group = groups[groups.length - 1]
    if (!group || group.date !== date) {
      group = { date, transactions: [], spent: 0, received: 0 }
      groups.push(group)
    }
    group.transactions.push(transaction)
    const amount = parseFloat(transaction.amount)
    if (transaction.type === "expense") group.spent += amount
    else group.received += amount
  }
  return groups
}

// "Today", "Yesterday", "Mon 8 Dec", or "Mon 8 Dec 2025" for another year
export function dayLabel(date: string, today = new Date()): string {
  const todayString = toLocalDateString(today)
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  if (date === todayString) return "Today"
  if (date === toLocalDateString(yesterday)) return "Yesterday"
  const day = new Date(`${date}T12:00:00`)
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(day.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }),
  }).format(day).replace(",", "")
}
