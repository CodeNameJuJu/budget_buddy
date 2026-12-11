import { beforeEach, describe, expect, it } from "vitest"
import {
  detectColumns,
  parseCsv,
  parseStatementAmount,
  parseStatementDate,
  readStatement,
  rememberedLayout,
  rememberLayout,
} from "./statementImport"

const capitec = `Nr,Account,Posting Date,Transaction Date,Description,Original Description,Parent Category,Category,Money In,Money Out,Fee,Balance
1,123,2026/11/02,2026/11/01,Checkers Hyper,CHECKERS HYPER 123,Food,Groceries,,-523.40,,1000.00
2,123,2026/11/03,2026/11/03,Salary,ACME SALARY,Income,Salary,25000.00,,,26000.00
`
const fnb = `2,'Account Number','62000000000','Cheque'
3,'Statement',
Date,Amount,Balance,Description
"01 Nov 2026","-1,234.50","9,000.00","POS PURCHASE WOOLWORTHS"
"02 Nov 2026","500.00","9,500.00","FNB APP PAYMENT FROM MOM"
`

describe("parseCsv", () => {
  it("keeps commas, quotes and line breaks inside quoted cells", () => {
    expect(parseCsv('a,"b, c","say ""hi""","two\nlines"\n1,2,3,4')).toEqual([
      ["a", "b, c", 'say "hi"', "two\nlines"],
      ["1", "2", "3", "4"],
    ])
  })

  it("detects semicolons and tabs", () => {
    expect(parseCsv("Datum;Bedrag\n15/11/2026;-750,00")).toEqual([["Datum", "Bedrag"], ["15/11/2026", "-750,00"]])
    expect(parseCsv("Date\tAmount\n2026-11-01\t10")).toEqual([["Date", "Amount"], ["2026-11-01", "10"]])
  })
})

describe("parseStatementDate", () => {
  it.each([
    ["2026-02-28", "2026-02-28"],
    ["2026/11/01", "2026-11-01"],
    ["15/11/2026", "2026-11-15"],
    ["01 Nov 2026", "2026-11-01"],
    ["5 Mei 2026", "2026-05-05"],
    ["3 Okt 2026", "2026-10-03"],
    ["20261105", "2026-11-05"],
  ])("reads %s", (input, expected) => {
    expect(parseStatementDate(input)).toBe(expected)
  })

  it("rejects dates that don't exist", () => {
    expect(parseStatementDate("31/02/2026")).toBeNull()
    expect(parseStatementDate("Opening balance")).toBeNull()
  })
})

describe("parseStatementAmount", () => {
  it.each([
    ["R 1 234,56", 1234.56],
    ["1.234,56", 1234.56],
    ["1,234.50", 1234.5],
    ["-1,234.50", -1234.5],
    ["(45.00)", -45],
    ["100.00 Dr", -100],
    ["100.00 Cr", 100],
    ["50.00-", -50],
    ["12,5", 12.5],
    ["1,234", 1234],
  ])("reads %s", (input, expected) => {
    expect(parseStatementAmount(input)).toBe(expected)
  })

  it("rejects text", () => {
    expect(parseStatementAmount("abc")).toBeNull()
    expect(parseStatementAmount("")).toBeNull()
  })
})

describe("detectColumns and readStatement", () => {
  it("reads a statement with money in and out columns", () => {
    const rows = parseCsv(capitec)
    const mapping = detectColumns(rows)
    expect(mapping).toMatchObject({ headerRow: 0, date: 3, description: 4, amount: -1, moneyIn: 8, moneyOut: 9 })
    expect(readStatement(rows, mapping).rows).toEqual([
      { line: 1, date: "2026-11-01", description: "Checkers Hyper", amount: "523.40", type: "expense" },
      { line: 2, date: "2026-11-03", description: "Salary", amount: "25000.00", type: "income" },
    ])
  })

  it("finds the headings below account details", () => {
    const rows = parseCsv(fnb)
    const mapping = detectColumns(rows)
    expect(mapping).toMatchObject({ headerRow: 2, date: 0, amount: 1, description: 3 })
    const statement = readStatement(rows, mapping)
    expect(statement.rows.map((row) => [row.amount, row.type])).toEqual([["1234.50", "expense"], ["500.00", "income"]])
    expect(statement.skipped).toBe(0)
  })

  it("guesses columns when there are no headings", () => {
    const rows = parseCsv("2026-11-01,Spar groceries,-300.00,4000.00\n2026-11-02,Uber,-85.20,3914.80")
    expect(detectColumns(rows)).toMatchObject({ headerRow: -1, date: 0, description: 1, amount: 2 })
  })
})

describe("remembered layouts", () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    globalThis.localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    } as Storage
  })

  it("uses the columns chosen last time for the same headings", () => {
    const rows = parseCsv(fnb)
    const detected = detectColumns(rows)
    expect(rememberedLayout(rows, detected)).toBeNull()
    rememberLayout(rows, { ...detected, description: 2 })
    expect(rememberedLayout(rows, detected)).toEqual({ ...detected, description: 2 })
  })

  it("ignores a remembered layout for a file with different headings", () => {
    const fnbRows = parseCsv(fnb)
    rememberLayout(fnbRows, { ...detectColumns(fnbRows), description: 2 })
    const capitecRows = parseCsv(capitec)
    expect(rememberedLayout(capitecRows, detectColumns(capitecRows))).toBeNull()
  })
})
