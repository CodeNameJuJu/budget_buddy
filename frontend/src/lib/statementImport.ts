// Reads a bank statement saved as CSV. Banks lay their files out differently,
// so the columns are guessed from the headings (or the values when there are
// none) and can be changed before importing.

export interface ColumnMapping {
  // Index of the heading row, or -1 when the file has none
  headerRow: number
  date: number
  description: number
  // Either one signed amount column, or separate money in and out columns
  amount: number
  moneyIn: number
  moneyOut: number
}

export interface StatementRow {
  // Position in the file, used as a stable key
  line: number
  date: string
  description: string
  // Always positive, with two decimals
  amount: string
  type: "income" | "expense"
}

export interface ParsedStatement {
  rows: StatementRow[]
  // Lines that had something in them but no usable date or amount
  skipped: number
}

const NONE = -1

// Splits CSV text into rows of cells, handling quoted cells with commas,
// quotes and line breaks. The delimiter (comma, semicolon or tab) is detected.
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "")
  const delimiter = detectDelimiter(clean)
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < clean.length; i++) {
    const char = clean[i]
    if (quoted) {
      if (char === '"' && clean[i + 1] === '"') {
        cell += '"'
        i++
      } else if (char === '"') {
        quoted = false
      } else {
        cell += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === delimiter) {
      row.push(cell.trim())
      cell = ""
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && clean[i + 1] === "\n") i++
      row.push(cell.trim())
      rows.push(row)
      row = []
      cell = ""
    } else {
      cell += char
    }
  }
  if (cell || row.length > 0) {
    row.push(cell.trim())
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c !== ""))
}

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).filter((line) => line.trim()).slice(0, 20)
  let best = ","
  let bestScore = 0
  for (const delimiter of [",", ";", "\t"]) {
    const score = sample.reduce((total, line) => total + line.split(delimiter).length - 1, 0)
    if (score > bestScore) {
      best = delimiter
      bestScore = score
    }
  }
  return best
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
// Afrikaans month names that don't start like the English ones
const AFRIKAANS_MONTHS: Record<string, number> = { mei: 5, okt: 10, des: 12 }

function isoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1990 || year > 2100) return null
  const date = new Date(year, month - 1, day)
  if (date.getMonth() !== month - 1) return null
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

// A statement date as YYYY-MM-DD. Numeric dates are read day first, as South
// African banks write them.
export function parseStatementDate(value: string): string | null {
  const text = value.trim()
  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (match) return isoDate(+match[1], +match[2], +match[3])
  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/)
  if (match) return isoDate(+match[3], +match[2], +match[1])
  match = text.match(/^(\d{4})(\d{2})(\d{2})$/)
  if (match) return isoDate(+match[1], +match[2], +match[3])
  match = text.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,})[\s,-]+(\d{4})/)
  if (match) {
    const name = match[2].slice(0, 3).toLowerCase()
    const month = MONTHS.indexOf(name) + 1 || AFRIKAANS_MONTHS[name]
    if (month) return isoDate(+match[3], month, +match[1])
  }
  return null
}

// A money value as a number, negative for money out. Handles R signs,
// thousands separators, decimal commas, brackets and Dr/Cr markers.
export function parseStatementAmount(value: string): number | null {
  let text = value.replace(/[\s\u00A0]/g, "").replace(/^R/i, "")
  if (!text) return null
  let negative = false
  if (/^\(.*\)$/.test(text)) {
    negative = true
    text = text.slice(1, -1)
  }
  if (/dr$/i.test(text)) {
    negative = true
    text = text.slice(0, -2)
  } else if (/cr$/i.test(text)) {
    text = text.slice(0, -2)
  }
  if (text.startsWith("-")) {
    negative = !negative
    text = text.slice(1)
  } else if (text.endsWith("-")) {
    negative = !negative
    text = text.slice(0, -1)
  }
  text = text.replace(/^R/i, "").replace(/^\+/, "")
  const lastComma = text.lastIndexOf(",")
  const lastDot = text.lastIndexOf(".")
  if (lastComma > -1 && lastDot > -1) {
    text = lastComma > lastDot ? text.replace(/\./g, "").replace(",", ".") : text.replace(/,/g, "")
  } else if (lastComma > -1) {
    text = /,\d{1,2}$/.test(text) && text.split(",").length === 2 ? text.replace(",", ".") : text.replace(/,/g, "")
  }
  if (!/^\d+(\.\d+)?$/.test(text)) return null
  const number = parseFloat(text)
  return negative ? -number : number
}

function findColumn(headings: string[], patterns: RegExp[], exclude: number[] = []): number {
  for (const pattern of patterns) {
    const index = headings.findIndex((heading, i) => !exclude.includes(i) && pattern.test(heading))
    if (index !== NONE) return index
  }
  return NONE
}

// Guesses which columns hold the date, description and amounts
export function detectColumns(rows: string[][]): ColumnMapping {
  const headerRow = rows.slice(0, 30).findIndex((row) =>
    row.some((cell) => /date|datum/i.test(cell)) &&
    row.some((cell) => /amount|bedrag|money|debit|credit|in$|out$/i.test(cell))
  )
  if (headerRow !== NONE) {
    const headings = rows[headerRow].map((cell) => cell.toLowerCase().trim())
    const date = findColumn(headings, [/^transaction date/, /^date$/, /^datum$/, /date|datum/])
    const amount = findColumn(headings, [/^amount$/, /^bedrag$/, /amount|bedrag/], [date])
    const moneyIn = amount === NONE ? findColumn(headings, [/money in/, /credit/, /deposit/, /(^|\s)in$/]) : NONE
    const moneyOut = amount === NONE ? findColumn(headings, [/money out/, /debit/, /withdrawal/, /(^|\s)out$/]) : NONE
    const description = findColumn(
      headings,
      [/^description$/, /^beskrywing$/, /description|beskrywing/, /details|narrative|reference|transaction|payee|memo/],
      [date, amount, moneyIn, moneyOut]
    )
    return { headerRow, date, description, amount, moneyIn, moneyOut }
  }

  // No headings: the first column with dates, the first number after it and
  // the column with the longest text
  const sample = rows.slice(0, 10)
  const columns = Math.max(...sample.map((row) => row.length))
  const fraction = (test: (cell: string) => boolean, column: number) =>
    sample.filter((row) => row[column] && test(row[column])).length / sample.length
  let date = NONE
  for (let i = 0; i < columns && date === NONE; i++) if (fraction((c) => parseStatementDate(c) !== null, i) > 0.5) date = i
  let amount = NONE
  for (let i = 0; i < columns && amount === NONE; i++) if (i !== date && fraction((c) => parseStatementAmount(c) !== null, i) > 0.5) amount = i
  let description = NONE
  let longest = 0
  for (let i = 0; i < columns; i++) {
    if (i === date || i === amount) continue
    const length = sample.reduce((total, row) => total + (parseStatementAmount(row[i] || "") === null ? (row[i] || "").length : 0), 0)
    if (length > longest) {
      longest = length
      description = i
    }
  }
  return { headerRow: NONE, date, description, amount, moneyIn: NONE, moneyOut: NONE }
}

export function readStatement(rows: string[][], mapping: ColumnMapping): ParsedStatement {
  const result: ParsedStatement = { rows: [], skipped: 0 }
  rows.forEach((row, line) => {
    if (line <= mapping.headerRow) return
    const date = mapping.date === NONE ? null : parseStatementDate(row[mapping.date] || "")
    let amount: number | null = null
    if (mapping.amount !== NONE) {
      amount = parseStatementAmount(row[mapping.amount] || "")
    } else {
      const moneyIn = mapping.moneyIn === NONE ? null : parseStatementAmount(row[mapping.moneyIn] || "")
      const moneyOut = mapping.moneyOut === NONE ? null : parseStatementAmount(row[mapping.moneyOut] || "")
      if (moneyIn) amount = Math.abs(moneyIn)
      else if (moneyOut) amount = -Math.abs(moneyOut)
    }
    if (!date || !amount) {
      // Lines before the first transaction, such as account details, are not
      // worth reporting
      if (result.rows.length > 0 || mapping.headerRow !== NONE) result.skipped++
      return
    }
    result.rows.push({
      line,
      date,
      description: mapping.description === NONE ? "" : (row[mapping.description] || "").replace(/\s+/g, " ").trim(),
      amount: Math.abs(amount).toFixed(2),
      type: amount < 0 ? "expense" : "income",
    })
  })
  return result
}


// Column choices are remembered per bank, recognised by the file's headings
// (or its number of columns when it has none)
const LAYOUT_KEY_PREFIX = "bb-import-layout:"

function layoutKey(rows: string[][], headerRow: number): string {
  const signature = headerRow >= 0
    ? rows[headerRow].map((cell) => cell.trim().toLowerCase()).join("|")
    : `columns:${Math.max(0, ...rows.slice(0, 10).map((row) => row.length))}`
  return LAYOUT_KEY_PREFIX + signature
}

export function rememberLayout(rows: string[][], mapping: ColumnMapping) {
  const { date, description, amount, moneyIn, moneyOut } = mapping
  localStorage.setItem(layoutKey(rows, mapping.headerRow), JSON.stringify({ date, description, amount, moneyIn, moneyOut }))
}

// The columns chosen last time for a file laid out like this one, if any
export function rememberedLayout(rows: string[][], detected: ColumnMapping): ColumnMapping | null {
  try {
    const saved = JSON.parse(localStorage.getItem(layoutKey(rows, detected.headerRow)) || "null")
    if (!saved) return null
    const columns = Math.max(0, ...rows.slice(0, 10).map((row) => row.length))
    const fields = ["date", "description", "amount", "moneyIn", "moneyOut"] as const
    if (fields.some((field) => typeof saved[field] !== "number" || saved[field] >= columns)) return null
    return { headerRow: detected.headerRow, ...saved }
  } catch {
    return null
  }
}
