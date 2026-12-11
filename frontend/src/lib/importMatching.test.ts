import { describe, expect, it } from "vitest"
import { findBill, lookupRange, matchStatementRows, type BillOption, type ExistingTransaction } from "./importMatching"
import type { StatementRow } from "./statementImport"

const row = (line: number, date: string, description: string, amount: string, type: "income" | "expense" = "expense"): StatementRow =>
  ({ line, date, description, amount, type })
const existing = (id: number, date: string, amount: string, extra: Partial<ExistingTransaction> = {}): ExistingTransaction =>
  ({ id, date, amount, type: "expense", ...extra })
const rent: BillOption = { id: 1, description: "Rent", amount: "9000.00", type: "expense", due_day: 1, is_active: true }
const gym: BillOption = { id: 2, description: "Virgin Active gym", amount: "650.00", type: "expense", due_day: 15, is_active: true }
const salary: BillOption = { id: 3, description: "Salary", amount: "30000.00", type: "income", due_day: 25, is_active: true }

describe("findBill", () => {
  it("recognises a bill by a word from its name", () => {
    expect(findBill(row(1, "2026-12-14", "DEBIT ORDER VIRGIN ACTIVE", "699.00"), [rent, gym])).toBe(gym)
  })

  it("recognises a bill by its amount near its usual day", () => {
    expect(findBill(row(1, "2026-12-02", "DEBIT ORDER 88231", "9000.00"), [rent, gym])).toBe(rent)
  })

  it("doesn't match the same amount far from the bill's day", () => {
    expect(findBill(row(1, "2026-12-15", "DEBIT ORDER 88231", "9000.00"), [rent])).toBeUndefined()
  })

  it("only matches bills of the same type and that are active", () => {
    expect(findBill(row(1, "2026-12-25", "ACME SALARY", "30000.00", "expense"), [salary])).toBeUndefined()
    expect(findBill(row(1, "2026-12-14", "VIRGIN ACTIVE", "650.00"), [{ ...gym, is_active: false }])).toBeUndefined()
  })
})

describe("matchStatementRows", () => {
  it("flags a line recorded on the same day", () => {
    const [match] = matchStatementRows([row(1, "2026-12-05", "Engen", "850.00")], [existing(10, "2026-12-05", "850")], [], 25)
    expect(match).toMatchObject({ kind: "duplicate", reason: "same-day" })
  })

  it("flags a line recorded a few days either side", () => {
    const [match] = matchStatementRows([row(1, "2026-12-05", "Engen", "850.00")], [existing(10, "2026-12-08", "850.00", { description: "Fuel" })], [], 25)
    expect(match).toMatchObject({ kind: "duplicate", reason: "near", existing: { id: 10 } })
  })

  it("doesn't flag the same amount a week away", () => {
    const [match] = matchStatementRows([row(1, "2026-12-05", "Engen", "850.00")], [existing(10, "2026-12-13", "850.00")], [], 25)
    expect(match.kind).toBe("new")
  })

  it("lets each recorded transaction account for one line only", () => {
    const rows = [row(1, "2026-12-05", "Coffee", "35.00"), row(2, "2026-12-05", "Coffee", "35.00")]
    const matches = matchStatementRows(rows, [existing(10, "2026-12-05", "35.00")], [], 25)
    expect(matches.map((m) => m.kind)).toEqual(["duplicate", "new"])
  })

  it("prefers exact matches over nearby ones", () => {
    const rows = [row(1, "2026-12-04", "Shop", "100.00"), row(2, "2026-12-05", "Shop", "100.00")]
    const matches = matchStatementRows(rows, [existing(10, "2026-12-05", "100.00"), existing(11, "2026-12-03", "100.00")], [], 25)
    expect(matches).toMatchObject([
      { kind: "duplicate", reason: "near", existing: { id: 11 } },
      { kind: "duplicate", reason: "same-day", existing: { id: 10 } },
    ])
  })

  it("flags a bill captured later in the same pay month, even at a different amount", () => {
    const rows = [row(1, "2026-12-01", "RENT PAYMENT", "9000.00")]
    const captured = existing(20, "2026-12-12", "9100.00", { recurring_transaction_id: rent.id })
    const [match] = matchStatementRows(rows, [captured], [rent], 25)
    expect(match).toMatchObject({ kind: "duplicate", reason: "bill", bill: rent })
  })

  it("offers to capture a bill that isn't captured in that pay month", () => {
    const rows = [row(1, "2026-12-01", "RENT PAYMENT", "9000.00")]
    // Captured in the previous pay month (25 Oct - 24 Nov)
    const lastMonth = existing(20, "2026-11-01", "9000.00", { recurring_transaction_id: rent.id })
    const [match] = matchStatementRows(rows, [lastMonth], [rent], 25)
    expect(match).toEqual({ kind: "bill", bill: rent })
  })

  it("flags salary recorded on payday when the bank paid it early", () => {
    const rows = [row(1, "2026-12-23", "ACME SALARY", "30000.00", "income")]
    const recorded = existing(30, "2026-12-25", "30000.00", { type: "income", recurring_transaction_id: salary.id })
    const [match] = matchStatementRows(rows, [recorded], [salary], 25)
    expect(match.kind).toBe("duplicate")
  })

  it("flags a transfer already recorded as a savings deposit", () => {
    const rows = [row(1, "2026-12-08", "TRANSFER TO SAVINGS POCKET", "1000.00"), row(2, "2026-12-09", "FROM SAVINGS", "200.00", "income")]
    const recorded = [
      existing(40, "2026-12-08", "1000.00", { type: "income", savings_allocation_id: 4 }),
      existing(41, "2026-12-09", "200.00", { type: "expense", savings_allocation_id: 5 }),
    ]
    expect(matchStatementRows(rows, recorded, [], 25).map((m) => m.kind)).toEqual(["duplicate", "duplicate"])
  })

  it("recognises transfers to savings", () => {
    const rows = [row(1, "2026-12-26", "TRANSFER TO SAVINGS POCKET", "2000.00"), row(2, "2026-12-27", "FNB APP TRANSFER TO JOHN", "300.00")]
    expect(matchStatementRows(rows, [], [], 25).map((m) => m.kind)).toEqual(["savings", "new"])
  })
})

describe("lookupRange", () => {
  it("covers whole pay months and a few days beyond the statement", () => {
    expect(lookupRange(["2026-12-10", "2026-12-02"], 1)).toEqual({ from: "2026-11-28", to: "2026-12-31" })
    expect(lookupRange(["2026-12-23"], 25)).toEqual({ from: "2026-11-25", to: "2026-12-27" })
  })
})
