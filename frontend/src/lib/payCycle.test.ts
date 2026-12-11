import { describe, expect, it } from "vitest"
import { formatPayCycle, payCycle } from "./payCycle"

const today = new Date(2026, 11, 11)

describe("payCycle", () => {
  it.each([
    [1, 0, "2026-12-01", "2026-12-31"],
    [25, 0, "2026-11-25", "2026-12-24"],
    [25, -1, "2026-10-25", "2026-11-24"],
    [11, 0, "2026-12-11", "2027-01-10"],
    // The 31st falls on the last day of shorter months, as on the backend
    [31, 0, "2026-11-30", "2026-12-30"],
    [31, -1, "2026-10-31", "2026-11-29"],
    [15, -12, "2025-11-15", "2025-12-14"],
  ])("billing day %i, offset %i", (day, offset, from, to) => {
    expect(payCycle(day, offset, today)).toEqual({ from, to })
  })
})

describe("formatPayCycle", () => {
  it("shows the year once, or twice across New Year", () => {
    expect(formatPayCycle({ from: "2026-11-25", to: "2026-12-24" })).toBe("25 Nov – 24 Dec 2026")
    expect(formatPayCycle({ from: "2026-12-25", to: "2027-01-24" })).toBe("25 Dec 2026 – 24 Jan 2027")
  })
})
