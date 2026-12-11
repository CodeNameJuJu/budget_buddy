import { describe, expect, it } from "vitest"
import { dayLabel, groupByDay } from "./transactionGroups"

describe("groupByDay", () => {
  it("groups consecutive days and adds up each day", () => {
    const groups = groupByDay([
      { id: 1, date: "2026-12-11T00:00:00Z", amount: "55.00", type: "expense" as const },
      { id: 2, date: "2026-12-11", amount: "500", type: "income" as const },
      { id: 3, date: "2026-12-11", amount: "20.50", type: "expense" as const },
      { id: 4, date: "2026-12-09", amount: "623.15", type: "expense" as const },
    ])
    expect(groups.map((g) => [g.date, g.transactions.map((t) => t.id), g.spent, g.received])).toEqual([
      ["2026-12-11", [1, 2, 3], 75.5, 500],
      ["2026-12-09", [4], 623.15, 0],
    ])
  })
})

describe("dayLabel", () => {
  const today = new Date(2026, 11, 11, 15)
  it.each([
    ["2026-12-11", "Today"],
    ["2026-12-10", "Yesterday"],
    ["2026-12-08", "Tue 8 Dec"],
    ["2025-12-08", "Mon 8 Dec 2025"],
  ])("%s is %s", (date, label) => {
    expect(dayLabel(date, today)).toBe(label)
  })
})
