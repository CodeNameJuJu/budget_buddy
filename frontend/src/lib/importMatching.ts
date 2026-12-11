import { payCycle } from "./payCycle"
import type { StatementRow } from "./statementImport"

// Bank dates and the date something was recorded in the app often differ by
// a few days, e.g. a bill captured after it went off, or pay that lands
// before a weekend payday
export const NEAR_DAYS = 4
// How close to its usual day a bill has to go off to be recognised by amount alone
const BILL_DUE_DAYS = 5

export interface ExistingTransaction {
  id: number
  date: string
  amount: string
  type: "income" | "expense"
  description?: string
  recurring_transaction_id?: number
  // Set on the transaction that records money moved into or out of a savings pot
  savings_allocation_id?: number
}

export interface BillOption {
  id: number
  description: string
  amount: string
  type: "income" | "expense"
  due_day?: number
  is_active: boolean
}

export type RowMatch =
  // Already in the app, so left out by default
  | { kind: "duplicate"; reason: "same-day" | "near" | "bill"; existing: ExistingTransaction; bill?: BillOption }
  // A bill (or regular income) that isn't captured yet for that month
  | { kind: "bill"; bill: BillOption }
  // Looks like money moved to or from savings
  | { kind: "savings" }
  | { kind: "new" }

// Words too common in bill names to identify one
const COMMON_WORDS = new Set(["bill", "bills", "payment", "monthly", "debit", "order", "account", "insurance", "premium"])
const SAVINGS_OUT = /savings?|spaar|stash|tfsa|tax[\s-]?free|own\s?acc(ount)?|money\s?market|notice\s?dep/i
const SAVINGS_IN = /savings?|spaar|stash|tfsa|own\s?acc(ount)?/i

// How a recorded transaction shows on the bank statement. A savings deposit
// is money into savings, which left the bank account, and a withdrawal the
// other way round.
function statementType(t: ExistingTransaction): "income" | "expense" {
  if (!t.savings_allocation_id) return t.type
  return t.type === "income" ? "expense" : "income"
}

function dayNumber(date: string): number {
  const [year, month, day] = date.slice(0, 10).split("-").map(Number)
  return Date.UTC(year, month - 1, day) / 86400000
}

function sameAmount(a: string | number, b: string | number): boolean {
  return Math.abs(Number(a) - Number(b)) < 0.005
}

// Distance between two days of the month, going round the end of the month
function dayOfMonthDistance(a: number, b: number): number {
  const distance = Math.abs(a - b)
  return Math.min(distance, 31 - distance)
}

// The bill a statement line most likely pays: by a word from its name, or by
// its exact amount close to the day it usually goes off
export function findBill(row: StatementRow, bills: BillOption[]): BillOption | undefined {
  const text = row.description.toLowerCase()
  const rowDay = Number(row.date.slice(8, 10))
  let best: { bill: BillOption; score: number } | undefined
  for (const bill of bills) {
    if (!bill.is_active || bill.type !== row.type) continue
    const words = bill.description.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length >= 4 && !COMMON_WORDS.has(word))
    const nameMatches = words.some((word) => text.includes(word))
    const amountMatches = sameAmount(bill.amount, row.amount)
    const dueNear = bill.due_day !== undefined && dayOfMonthDistance(rowDay, bill.due_day) <= BILL_DUE_DAYS
    const score = nameMatches ? 2 + (amountMatches ? 1 : 0) : amountMatches && dueNear ? 1 : 0
    if (score > 0 && (!best || score > best.score)) best = { bill, score }
  }
  return best?.bill
}

export function looksLikeSavings(row: StatementRow): boolean {
  return (row.type === "expense" ? SAVINGS_OUT : SAVINGS_IN).test(row.description)
}

// Decides, for each statement line, whether it is already recorded, pays a
// bill, moves savings or is new. Each recorded transaction accounts for at
// most one line, so two identical coffees on one day leave one to import.
export function matchStatementRows(
  rows: StatementRow[],
  existing: ExistingTransaction[],
  bills: BillOption[],
  billingCycleDay: number
): RowMatch[] {
  const used = new Set<number>()
  const matches: (RowMatch | null)[] = rows.map(() => null)
  const take = (predicate: (t: ExistingTransaction) => boolean, rank: (t: ExistingTransaction) => number = () => 0) => {
    const found = existing.filter((t) => !used.has(t.id) && predicate(t)).sort((a, b) => rank(a) - rank(b))[0]
    if (found) used.add(found.id)
    return found
  }

  // Exact matches first, so a nearby match can't take one that belongs to another line
  rows.forEach((row, i) => {
    const found = take((t) => statementType(t) === row.type && t.date.slice(0, 10) === row.date && sameAmount(t.amount, row.amount))
    if (found) matches[i] = { kind: "duplicate", reason: "same-day", existing: found }
  })

  // A bill already captured in the same pay month, whatever the amount or day
  const billFor = rows.map((row) => findBill(row, bills))
  rows.forEach((row, i) => {
    const bill = billFor[i]
    if (matches[i] || !bill) return
    const cycle = payCycle(billingCycleDay, 0, new Date(`${row.date}T12:00:00`))
    const found = take((t) => t.recurring_transaction_id === bill.id && t.date.slice(0, 10) >= cycle.from && t.date.slice(0, 10) <= cycle.to)
    if (found) matches[i] = { kind: "duplicate", reason: "bill", existing: found, bill }
  })

  // The same amount recorded a few days either side
  rows.forEach((row, i) => {
    if (matches[i]) return
    const day = dayNumber(row.date)
    const found = take(
      (t) => statementType(t) === row.type && sameAmount(t.amount, row.amount) && Math.abs(dayNumber(t.date) - day) <= NEAR_DAYS,
      (t) => Math.abs(dayNumber(t.date) - day)
    )
    if (found) matches[i] = { kind: "duplicate", reason: "near", existing: found }
  })

  return rows.map((row, i) => {
    if (matches[i]) return matches[i]!
    if (billFor[i]) return { kind: "bill", bill: billFor[i]! }
    if (looksLikeSavings(row)) return { kind: "savings" }
    return { kind: "new" }
  })
}

// The dates to look up recorded transactions for: the whole pay months the
// statement touches, and a few days beyond its first and last lines
export function lookupRange(dates: string[], billingCycleDay: number): { from: string; to: string } {
  const sorted = [...dates].sort()
  const first = payCycle(billingCycleDay, 0, new Date(`${sorted[0]}T12:00:00`)).from
  const last = payCycle(billingCycleDay, 0, new Date(`${sorted[sorted.length - 1]}T12:00:00`)).to
  const before = isoShift(sorted[0], -NEAR_DAYS)
  const after = isoShift(sorted[sorted.length - 1], NEAR_DAYS)
  return { from: before < first ? before : first, to: after > last ? after : last }
}

function isoShift(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}
