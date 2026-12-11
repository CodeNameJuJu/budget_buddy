import { useEffect, useMemo, useRef, useState } from "react"
import { FileUp } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useTheme } from "@/contexts/ThemeContext"
import { useAccount } from "@/contexts/AccountContext"
import { useTransactionSheet } from "@/contexts/TransactionSheetContext"
import {
  categoryRulesApi,
  recurringApi,
  savingsApi,
  transactionsApi,
  type Category,
  type CategoryRule,
  type ImportTransaction,
  type RecurringTransaction,
  type SavingsPot,
  type Transaction,
} from "@/lib/api"
import { matchCategoryRule } from "@/lib/categoryRules"
import { detectColumns, parseCsv, readStatement, rememberedLayout, rememberLayout, type ColumnMapping } from "@/lib/statementImport"
import { lookupRange, matchStatementRows, type RowMatch } from "@/lib/importMatching"
import { cn, formatCurrency, formatDate } from "@/lib/utils"

// Matches maxImportRows in core/functions/transactions/transactions_import.go
const MAX_IMPORT_ROWS = 1000

interface ImportStatementDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: Category[]
}

// Choices the user made for a line, over the defaults. recordAs is "" (no
// category), "c:<category>", "b:<bill>" or "s:<savings pot>".
interface RowChoice {
  include?: boolean
  recordAs?: string
}

export default function ImportStatementDialog({ open, onOpenChange, categories }: ImportStatementDialogProps) {
  const { theme } = useTheme()
  const { account, accountId } = useAccount()
  const { notifyChanged, showMessage } = useTransactionSheet()
  const mutedText = theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"
  const selectClass = cn("flex h-9 rounded-xl border px-2 py-1 text-xs shadow-sm w-full", "glass-input")
  const fileInput = useRef<HTMLInputElement>(null)
  const billingDay = account?.billing_cycle_day || 1

  const [fileName, setFileName] = useState("")
  const [cells, setCells] = useState<string[][]>([])
  const [mapping, setMapping] = useState<ColumnMapping | null>(null)
  const [usingRememberedLayout, setUsingRememberedLayout] = useState(false)
  const [rules, setRules] = useState<CategoryRule[]>([])
  const [bills, setBills] = useState<RecurringTransaction[]>([])
  const [pots, setPots] = useState<SavingsPot[]>([])
  // Transactions already recorded over the statement's dates
  const [existing, setExisting] = useState<Transaction[] | null>(null)
  const [choices, setChoices] = useState<Record<number, RowChoice>>({})
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    if (!open || !accountId) return
    setFileName("")
    setCells([])
    setMapping(null)
    setChoices({})
    setError(null)
    setExisting(null)
    categoryRulesApi.list().then((r) => setRules(r.data || [])).catch(() => setRules([]))
    recurringApi.list({ active_only: true }).then((r) => setBills(r.data || [])).catch(() => setBills([]))
    savingsApi.listPots(accountId).then((r) => setPots(r.data || [])).catch(() => setPots([]))
  }, [open, accountId])

  const statement = useMemo(() => (mapping ? readStatement(cells, mapping) : null), [cells, mapping])

  // Look up what is already recorded over the same pay months, to flag repeats
  useEffect(() => {
    if (!accountId || !statement || statement.rows.length === 0) return
    const range = lookupRange(statement.rows.map((row) => row.date), billingDay)
    setExisting(null)
    transactionsApi.list(accountId, { date_from: range.from, date_to: range.to, limit: "10000" })
      .then((response) => setExisting(response.data || []))
      .catch(() => setExisting([]))
  }, [accountId, statement, billingDay])

  const matches = useMemo<RowMatch[]>(
    () => (statement && existing ? matchStatementRows(statement.rows, existing, bills, billingDay) : statement?.rows.map(() => ({ kind: "new" as const })) || []),
    [statement, existing, bills, billingDay]
  )

  const rows = useMemo(() => {
    if (!statement) return []
    return statement.rows.map((row, i) => {
      const match = matches[i] || { kind: "new" as const }
      const choice = choices[row.line] || {}
      let recordAs = ""
      if (match.kind === "bill") recordAs = `b:${match.bill.id}`
      else if (match.kind === "savings" && pots.length > 0) recordAs = `s:${(pots.find((p) => row.description.toLowerCase().includes(p.name.toLowerCase())) || pots[0]).id}`
      else {
        const suggested = matchCategoryRule(rules, row.description, row.type)
        if (suggested) recordAs = `c:${suggested}`
      }
      return {
        ...row,
        match,
        include: choice.include ?? match.kind !== "duplicate",
        recordAs: choice.recordAs ?? recordAs,
      }
    })
  }, [statement, matches, choices, rules, pots])

  const included = rows.filter((row) => row.include)
  const duplicates = rows.filter((row) => row.match.kind === "duplicate").length
  const columnOptions = cells[mapping?.headerRow ?? 0]?.map((cell, i) => ({
    index: i,
    label: mapping && mapping.headerRow >= 0 && cell ? cell : `Column ${i + 1}${cell ? ` (${cell.slice(0, 20)})` : ""}`,
  })) || []

  async function handleFile(file: File) {
    setError(null)
    setChoices({})
    try {
      const parsed = parseCsv(await file.text())
      const detected = detectColumns(parsed)
      const remembered = rememberedLayout(parsed, detected)
      const chosen = remembered || detected
      setFileName(file.name)
      setCells(parsed)
      setMapping(chosen)
      setUsingRememberedLayout(Boolean(remembered))
      if (readStatement(parsed, chosen).rows.length === 0) {
        setError("No transactions were found with these columns. Check the date and amount columns below.")
      }
    } catch {
      setError("That file could not be read. Download the statement from your bank as a CSV file and try again.")
    }
  }

  function setChoice(line: number, choice: RowChoice) {
    setChoices((current) => ({ ...current, [line]: { ...current[line], ...choice } }))
  }

  function setAll(include: boolean) {
    setChoices((current) => {
      const next = { ...current }
      for (const row of rows) next[row.line] = { ...next[row.line], include }
      return next
    })
  }

  function toImport(row: (typeof rows)[number]): ImportTransaction {
    const [kind, id] = row.recordAs.split(":")
    const transaction: ImportTransaction = { date: row.date, description: row.description || undefined, amount: row.amount, type: row.type }
    if (kind === "c") transaction.category_id = Number(id)
    if (kind === "b") transaction.recurring_transaction_id = Number(id)
    if (kind === "s") transaction.savings_pot_id = Number(id)
    return transaction
  }

  async function handleImport() {
    if (included.length === 0 || !mapping) return
    setImporting(true)
    setError(null)
    try {
      const result = await transactionsApi.import(included.map(toImport))
      rememberLayout(cells, mapping)
      notifyChanged()
      onOpenChange(false)
      const imported = result.data?.imported ?? included.length
      showMessage("success", `Imported ${imported} transaction${imported === 1 ? "" : "s"}`)
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Could not import the transactions")
    } finally {
      setImporting(false)
    }
  }

  function describeMatch(match: RowMatch): { badge: string; detail?: string } | null {
    switch (match.kind) {
      case "duplicate":
        if (match.reason === "bill") return { badge: "Already captured", detail: `as your ${match.bill!.description} bill this month` }
        if (match.reason === "near") return { badge: "Probably recorded", detail: `as "${match.existing.description || "a transaction"}" on ${formatDate(match.existing.date)}` }
        return { badge: "Already recorded" }
      case "bill":
        return { badge: match.bill.type === "income" ? "Regular income" : "Bill" }
      case "savings":
        return pots.length > 0 ? { badge: "Savings" } : null
      default:
        return null
    }
  }

  function renderColumnSelect(label: string, field: keyof Omit<ColumnMapping, "headerRow">, allowNone = false) {
    if (!mapping) return null
    return (
      <label className="space-y-1">
        <span className={cn("text-xs font-medium", mutedText)}>{label}</span>
        <select
          className={selectClass}
          value={mapping[field]}
          onChange={(e) => {
            setChoices({})
            setUsingRememberedLayout(false)
            setMapping({ ...mapping, [field]: parseInt(e.target.value) })
          }}
        >
          {allowNone && <option value={-1}>None</option>}
          {columnOptions.map((option) => <option key={option.index} value={option.index}>{option.label}</option>)}
        </select>
      </label>
    )
  }

  function renderRecordAs(row: (typeof rows)[number]) {
    const typeBills = bills.filter((b) => b.type === row.type)
    return (
      <select
        aria-label={`Record ${row.description || "this line"} as`}
        className={cn(selectClass, "ml-7 w-[calc(100%-1.75rem)]")}
        value={row.recordAs}
        onChange={(e) => setChoice(row.line, { recordAs: e.target.value })}
      >
        <optgroup label={row.type === "expense" ? "Spending" : "Income"}>
          <option value="">No category</option>
          {categories.filter((c) => c.type === row.type).map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}
        </optgroup>
        {typeBills.length > 0 && (
          <optgroup label={row.type === "expense" ? "Capture as a bill" : "Regular income"}>
            {typeBills.map((b) => <option key={b.id} value={`b:${b.id}`}>{b.description}</option>)}
          </optgroup>
        )}
        {pots.length > 0 && (
          <optgroup label={row.type === "expense" ? "Paid into savings" : "Taken from savings"}>
            {pots.map((p) => <option key={p.id} value={`s:${p.id}`}>{p.name}</option>)}
          </optgroup>
        )}
      </select>
    )
  }

  function renderChooseFile() {
    return (
      <div className="space-y-4">
        <p className={cn("text-sm", mutedText)}>
          Download your statement from your bank's app or online banking as a <strong>CSV</strong> file, then choose it here.
          You can check every line before anything is added. Bills and transfers to savings are recognised, and lines you've
          already recorded are left out.
        </p>
        <input ref={fileInput} type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
        <Button type="button" className="w-full" onClick={() => fileInput.current?.click()}>
          <FileUp className="h-4 w-4 mr-2" />
          Choose statement
        </Button>
      </div>
    )
  }

  function renderReview() {
    if (!mapping || !statement) return null
    const usesAmount = mapping.amount !== -1
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="truncate font-medium">{fileName}</span>
          <button type="button" className={cn("text-xs font-medium underline underline-offset-2 flex-shrink-0", mutedText)} onClick={() => fileInput.current?.click()}>Choose another</button>
          <input ref={fileInput} type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
        </div>

        <details className="rounded-xl border glass-card p-3" open={statement.rows.length === 0}>
          <summary className="text-sm font-medium cursor-pointer">
            Columns{usingRememberedLayout && <span className={cn("font-normal text-xs ml-2", mutedText)}>as you set them last time</span>}
          </summary>
          <div className="grid grid-cols-2 gap-2 mt-3">
            {renderColumnSelect("Date", "date")}
            {renderColumnSelect("Description", "description", true)}
            {usesAmount ? renderColumnSelect("Amount", "amount") : (
              <>
                {renderColumnSelect("Money in", "moneyIn", true)}
                {renderColumnSelect("Money out", "moneyOut", true)}
              </>
            )}
            <label className="space-y-1">
              <span className={cn("text-xs font-medium", mutedText)}>Amounts are in</span>
              <select
                className={selectClass}
                value={usesAmount ? "one" : "two"}
                onChange={(e) => {
                  setChoices({})
                  setUsingRememberedLayout(false)
                  setMapping(e.target.value === "one"
                    ? { ...mapping, amount: mapping.moneyIn !== -1 ? mapping.moneyIn : 0, moneyIn: -1, moneyOut: -1 }
                    : { ...mapping, moneyIn: mapping.amount, moneyOut: -1, amount: -1 })
                }}
              >
                <option value="one">One column</option>
                <option value="two">Money in and out columns</option>
              </select>
            </label>
          </div>
        </details>

        {rows.length > 0 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={cn("text-xs", mutedText)}>
                {rows.length} line{rows.length === 1 ? "" : "s"}
                {duplicates > 0 && ` · ${duplicates} already in the app, so left out`}
                {statement.skipped > 0 && ` · ${statement.skipped} unreadable skipped`}
              </p>
              <div className="flex gap-3 text-xs font-medium">
                <button type="button" className="underline underline-offset-2" onClick={() => setAll(true)}>Select all</button>
                <button type="button" className="underline underline-offset-2" onClick={() => setAll(false)}>Select none</button>
              </div>
            </div>
            <ul className="divide-y glass-divider rounded-xl border glass-card max-h-[45dvh] overflow-y-auto">
              {rows.map((row) => {
                const described = describeMatch(row.match)
                return (
                  <li key={row.line} className={cn("p-3 space-y-2", !row.include && "opacity-60")}>
                    <label className="flex items-start gap-3">
                      <input type="checkbox" className="mt-1 h-4 w-4 accent-[#6BAF92]" checked={row.include} onChange={(e) => setChoice(row.line, { include: e.target.checked })} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-medium truncate">{row.description || "No description"}</span>
                        <span className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-xs mt-0.5", mutedText)}>
                          {formatDate(row.date)}
                          {described && <Badge variant="outline" className="text-[10px] px-1.5 py-0">{described.badge}</Badge>}
                          {described?.detail && <span className="w-full truncate">{described.detail}</span>}
                        </span>
                      </span>
                      <span className={cn("text-sm font-semibold whitespace-nowrap", row.type === "income" ? (theme === "light" ? "text-[#3E7A5E]" : "text-[#A8D5BA]") : "text-red-500 dark:text-red-400")}>
                        {row.type === "income" ? "+" : "-"}{formatCurrency(row.amount)}
                      </span>
                    </label>
                    {row.include && renderRecordAs(row)}
                  </li>
                )
              })}
            </ul>
          </>
        )}

        {included.length > MAX_IMPORT_ROWS && (
          <p className="text-sm text-red-500">Import at most {MAX_IMPORT_ROWS} lines at a time. Untick some, or split the statement.</p>
        )}
        <div className="flex flex-col sm:flex-row-reverse gap-2">
          <Button type="button" className="w-full sm:w-auto" disabled={importing || included.length === 0 || included.length > MAX_IMPORT_ROWS || existing === null} onClick={handleImport}>
            {importing ? "Importing..." : existing === null && rows.length > 0 ? "Checking for repeats..." : `Import ${included.length} transaction${included.length === 1 ? "" : "s"}`}
          </Button>
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => onOpenChange(false)}>Cancel</Button>
        </div>
      </div>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-1.5rem)] max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto overflow-x-hidden rounded-2xl p-4 sm:p-6 grid-cols-[minmax(0,1fr)]">
        <DialogHeader className="text-left">
          <DialogTitle>Import a bank statement</DialogTitle>
          <DialogDescription className="sr-only">Add the transactions from a CSV statement</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        {mapping ? renderReview() : renderChooseFile()}
      </DialogContent>
    </Dialog>
  )
}
