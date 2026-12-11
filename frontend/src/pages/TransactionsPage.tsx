import { useState, useEffect, useRef } from "react"
import { Plus, Trash2, Download, Tag as TagIcon, ArrowLeftRight, ChevronLeft, ChevronRight, Search, X, FileUp, Check, CheckSquare } from "lucide-react"
import { IconChip } from "@/components/ui/icon-chip"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { FlashMessage } from "@/components/ui/flash-message"
import SwipeableRow from "@/components/transactions/SwipeableRow"
import ImportStatementDialog from "@/components/transactions/ImportStatementDialog"
import { useFlashMessage } from "@/hooks/useFlashMessage"
import { useTransactionSheet } from "@/contexts/TransactionSheetContext"
import { useAccount } from "@/contexts/AccountContext"
import { useTheme } from "@/contexts/ThemeContext"
import { payCycle, formatPayCycle } from "@/lib/payCycle"
import { groupByDay, dayLabel } from "@/lib/transactionGroups"
import { transactionsApi, categoriesApi, accountsApi, type Transaction, type Category, type AccountMember } from "@/lib/api"
import { cn, formatCurrency, formatDate, toCsv, todayLocal } from "@/lib/utils"

const EXPORT_ROW_LIMIT = 10000
const TRANSACTIONS_PAGE_SIZE = 50
// Searching looks through every month, not only the one shown
const ALL_TIME_FROM = "2000-01-01"
const SEARCH_DELAY_MS = 300

export default function TransactionsPage() {
  const { theme } = useTheme()
  const { account, accountId } = useAccount()
  const transactionSheet = useTransactionSheet()
  const mutedText = theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"
  const strongText = theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"
  const { message, showMessage, clearMessage } = useFlashMessage()
  const [categories, setCategories] = useState<Category[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [transactionsLoaded, setTransactionsLoaded] = useState(false)
  const [count, setCount] = useState(0)
  const [transactionPage, setTransactionPage] = useState(0)
  // People on the account, to show who added each transaction when shared
  const [members, setMembers] = useState<AccountMember[]>([])
  const [showImport, setShowImport] = useState(false)
  // 0 is the current pay month, -1 the one before
  const [cycleOffset, setCycleOffset] = useState(0)
  const [searchText, setSearchText] = useState("")
  const [search, setSearch] = useState("")
  const [filterTransactionType, setFilterTransactionType] = useState<string>("")
  const [filterTransactionCategory, setFilterTransactionCategory] = useState<string>("")
  const [exporting, setExporting] = useState(false)
  // Choosing several transactions to change their category at once
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [bulkCategory, setBulkCategory] = useState("")
  const [applyingBulk, setApplyingBulk] = useState(false)
  const cycle = payCycle(account?.billing_cycle_day || 1, cycleOffset)

  useEffect(() => {
    if (accountId) {
      categoriesApi.list(accountId).then((response) => setCategories(response.data || [])).catch(() => setCategories([]))
      loadTransactions()
      accountsApi.members().then((response) => setMembers(response.data || [])).catch(() => setMembers([]))
    }
  }, [accountId])

  const firstFilterRun = useRef(true)
  useEffect(() => {
    // The first load is done with everything else above
    if (firstFilterRun.current) {
      firstFilterRun.current = false
      return
    }
    if (accountId) {
      loadTransactions(0)
    }
    // A new filter starts again from the first page, with nothing selected
    setTransactionPage(0)
    setSelectedIds(new Set())
  }, [filterTransactionType, filterTransactionCategory, cycleOffset, search])

  // Search once typing pauses rather than on every letter
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [searchText])

  // A transaction was added, changed or deleted, here or from the add button
  const firstVersion = useRef(transactionSheet.version)
  useEffect(() => {
    if (transactionSheet.version === firstVersion.current || !accountId) return
    loadTransactions()
  }, [transactionSheet.version])

  // The filters, search and month the list and the export show
  function transactionFilterParams(): Record<string, string> {
    const params: Record<string, string> = {}
    if (filterTransactionType) params.type = filterTransactionType
    if (filterTransactionCategory) params.category_id = filterTransactionCategory
    if (search) {
      params.search = search
      params.date_from = ALL_TIME_FROM
    } else {
      params.date_from = cycle.from
      params.date_to = cycle.to
    }
    return params
  }

  async function loadTransactions(page = transactionPage) {
    if (!accountId) return
    try {
      const params = transactionFilterParams()
      params.limit = String(TRANSACTIONS_PAGE_SIZE)
      params.offset = String(page * TRANSACTIONS_PAGE_SIZE)
      const response = await transactionsApi.list(accountId, params)
      setTransactions(response.data || [])
      setCount(response.count)
      setTransactionsLoaded(true)
      // A load that failed earlier, for example while offline, has now worked
      if (message?.type === "error") clearMessage()
    } catch (error) {
      console.error("Failed to load data", error)
      showMessage("error", error instanceof Error ? `Could not load transactions: ${error.message}` : "Could not load transactions")
    }
  }

  function goToTransactionPage(page: number) {
    setSelectedIds(new Set())
    setTransactionPage(page)
    loadTransactions(page)
  }

  function getMemberName(userID?: number): string | null {
    if (!userID || members.length < 2) return null
    const member = members.find((m) => m.id === userID)
    return member ? member.first_name || member.email : null
  }

  async function handleExportData() {
    if (!accountId) return
    setExporting(true)
    try {
      // The list endpoint returns 50 rows by default, so ask for every row in
      // the current view
      const response = await transactionsApi.list(accountId, {
        ...transactionFilterParams(),
        limit: String(EXPORT_ROW_LIMIT),
      })
      const transactions = response.data || []
      
      const headers = ["Date", "Description", "Category", "Amount", "Type", "Tags", "Notes"]
      const rows = transactions.map(t => [
        t.date,
        t.description || "",
        t.category?.name || "",
        t.amount,
        t.type,
        t.tags ? JSON.parse(t.tags).join(", ") : "",
        t.notes || "",
      ])
      
      const csvContent = toCsv(headers, rows)
      const blob = new Blob([csvContent], { type: "text/csv" })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `transactions_${todayLocal()}.csv`
      a.click()
      window.URL.revokeObjectURL(url)
      showMessage("success", "Transactions exported successfully")
    } catch (error) {
      console.error("Failed to export data", error)
      showMessage("error", "Failed to export transactions")
    } finally {
      setExporting(false)
    }
  }

  function renderTransactionPaging() {
    const first = transactionPage * TRANSACTIONS_PAGE_SIZE + 1
    const last = Math.min(count, (transactionPage + 1) * TRANSACTIONS_PAGE_SIZE)
    const lastPage = Math.ceil(count / TRANSACTIONS_PAGE_SIZE) - 1
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 xs:px-4 lg:px-6 py-3 border-t glass-divider">
        <span className={cn("text-xs", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Showing {first}-{last} of {count}</span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={transactionPage === 0} onClick={() => goToTransactionPage(transactionPage - 1)}>Previous</Button>
          <Button variant="outline" size="sm" disabled={transactionPage >= lastPage} onClick={() => goToTransactionPage(transactionPage + 1)}>Next</Button>
        </div>
      </div>
    )
  }

  // Says why the list is empty and offers the next step
  function renderNoTransactions() {
    const filtered = Boolean(filterTransactionType || filterTransactionCategory)
    let title = "Nothing recorded this pay month yet"
    let body = "Add what you spend as you go, or import a statement from your bank to catch up in one go."
    if (search) {
      title = `Nothing matches "${search}"`
      body = filtered ? "Try another word, or clear the type and category filters." : "Try another word, or part of the name."
    } else if (filtered) {
      title = "No transactions match these filters"
      body = "Try All, or another category."
    } else if (cycleOffset < 0) {
      title = "Nothing recorded in this pay month"
      body = "Import that month's bank statement to fill it in."
    }
    return (
      <div className="text-center py-10 px-4">
        <ArrowLeftRight className={cn("h-10 w-10 mx-auto mb-3 opacity-60", mutedText)} />
        <h2 className={cn("text-base font-semibold mb-1", strongText)}>{title}</h2>
        <p className={cn("text-sm max-w-sm mx-auto", mutedText)}>{body}</p>
        <div className="flex flex-wrap justify-center gap-2 mt-4">
          {search || filtered ? (
            <Button variant="outline" size="sm" onClick={() => { setSearchText(""); setFilterTransactionType(""); setFilterTransactionCategory("") }}>
              Clear search and filters
            </Button>
          ) : (
            <>
              <Button size="sm" onClick={() => transactionSheet.openAdd()}>
                <Plus className="h-4 w-4 mr-1" />
                Add transaction
              </Button>
              <Button size="sm" variant="outline" onClick={() => setShowImport(true)}>
                <FileUp className="h-4 w-4 mr-1" />
                Import statement
              </Button>
            </>
          )}
        </div>
      </div>
    )
  }

  function toggleSelected(id: number) {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function stopSelecting() {
    setSelecting(false)
    setSelectedIds(new Set())
    setBulkCategory("")
  }

  // Selected transactions of one type can be moved to one of its categories
  const selectedTransactions = transactions.filter((t) => selectedIds.has(t.id))
  const selectedTypes = new Set(selectedTransactions.map((t) => t.type))
  const bulkType = selectedTypes.size === 1 ? [...selectedTypes][0] : null

  async function applyBulkCategory() {
    if (!bulkType || selectedTransactions.length === 0 || bulkCategory === "") return
    setApplyingBulk(true)
    try {
      // 0 clears the category
      await Promise.all(selectedTransactions.map((t) => transactionsApi.update(t.id, { category_id: Number(bulkCategory) })))
      const name = categories.find((c) => String(c.id) === bulkCategory)?.name
      const moved = `${selectedTransactions.length} transaction${selectedTransactions.length === 1 ? "" : "s"}`
      showMessage("success", name ? `Moved ${moved} to ${name}` : `Removed the category from ${moved}`)
      stopSelecting()
      transactionSheet.notifyChanged()
    } catch (error) {
      showMessage("error", error instanceof Error && error.message ? error.message : "Could not change the categories")
    } finally {
      setApplyingBulk(false)
    }
  }

  function renderTransactionRow(t: Transaction) {
    const tags: string[] = t.tags ? JSON.parse(t.tags) : []
    const addedBy = getMemberName(t.created_by_user_id)
    const name = t.description || "transaction"
    const isSelected = selectedIds.has(t.id)
    return (
      <SwipeableRow key={t.id} onDelete={() => transactionSheet.deleteTransaction(t)} deleteLabel={`Delete ${name}`} disabled={selecting}>
        <div className={cn("flex items-center gap-2 transition-colors", isSelected ? "bg-[#6BAF92]/15" : theme === "light" ? "hover:bg-[#E6E0D6]/20" : "hover:bg-[#38352F]/20")}>
          {/* The whole row opens the transaction for editing, or selects it */}
          <button
            type="button"
            onClick={() => (selecting ? toggleSelected(t.id) : transactionSheet.openEdit(t))}
            aria-label={selecting ? `Select ${name}` : `Edit ${name}`}
            aria-pressed={selecting ? isSelected : undefined}
            className="flex flex-1 min-w-0 items-center gap-3 px-4 lg:px-6 py-3 text-left"
          >
            {selecting && (
              <span className={cn("flex h-5 w-5 flex-shrink-0 items-center justify-center rounded border-2", isSelected ? "bg-[#6BAF92] border-[#6BAF92] text-white" : "border-current opacity-50")}>
                {isSelected && <Check className="h-3.5 w-3.5" />}
              </span>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{t.description || "Untitled transaction"}</p>
              <p className={cn("text-xs truncate mt-0.5", mutedText)}>
                {[t.category?.name || "No category", addedBy && `Added by ${addedBy}`].filter(Boolean).join(" · ")}
              </p>
              {tags.length > 0 && (
                <div className="flex items-center gap-1 mt-1">
                  <TagIcon className={cn("h-3 w-3", mutedText)} />
                  {tags.slice(0, 2).map((tag) => (
                    <Badge key={tag} variant="outline" className="text-xs px-1 py-0">{tag}</Badge>
                  ))}
                  {tags.length > 2 && <Badge variant="outline" className="text-xs px-1 py-0">+{tags.length - 2}</Badge>}
                </div>
              )}
            </div>
            <span className={cn("text-sm font-semibold whitespace-nowrap", t.type === "income" ? (theme === "light" ? "text-[#3E7A5E]" : "text-[#A8D5BA]") : "text-red-500 dark:text-red-400")}>
              {t.type === "income" ? "+" : "-"}{formatCurrency(t.amount)}
            </span>
          </button>
          {!selecting && (
            <Button variant="ghost" size="icon" aria-label={`Delete ${name}`} className={cn("hidden sm:inline-flex mr-2 lg:mr-4 flex-shrink-0", theme === "light" ? "text-[#6C7A73] hover:text-red-400" : "text-[#B5AD9F] hover:text-red-400")} onClick={() => transactionSheet.deleteTransaction(t)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </SwipeableRow>
    )
  }

  // Shown at the bottom of the screen while selecting
  function renderBulkBar() {
    const typeCategories = bulkType ? categories.filter((c) => c.type === bulkType) : []
    return (
      <div className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6 lg:left-auto lg:right-8 lg:w-[30rem] z-40 rounded-2xl border glass-strong shadow-xl p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-semibold">{selectedIds.size} selected</span>
          <div className="flex gap-3 text-xs font-medium">
            <button type="button" className="underline underline-offset-2" onClick={() => setSelectedIds(new Set(transactions.map((t) => t.id)))}>Select all {transactions.length}</button>
            <button type="button" className="underline underline-offset-2" onClick={stopSelecting}>Cancel</button>
          </div>
        </div>
        {selectedIds.size > 0 && !bulkType ? (
          <p className={cn("text-xs", mutedText)}>Select only income or only expenses to change their category.</p>
        ) : (
          <div className="flex gap-2">
            <select aria-label="New category" className={cn("flex h-9 flex-1 min-w-0 rounded-xl border px-2 text-sm", "glass-input")} value={bulkCategory} onChange={(e) => setBulkCategory(e.target.value)} disabled={selectedIds.size === 0}>
              <option value="">Move to category...</option>
              {typeCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="0">No category</option>
            </select>
            <Button size="sm" onClick={applyBulkCategory} disabled={applyingBulk || selectedIds.size === 0 || bulkCategory === ""}>
              {applyingBulk ? "Saving..." : "Apply"}
            </Button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6 px-2 sm:px-4 tone-sky">
      <FlashMessage message={message} />
      <div className="space-y-3 xs:space-y-4 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2" data-tutorial="transactions-page">
          <div>
            <h1 className={cn("text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-3", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
              <IconChip icon={ArrowLeftRight} size="lg" />
              Transactions
            </h1>
            <p className={cn("text-xs sm:text-sm mt-2", mutedText)}>{count} transaction{count !== 1 ? "s" : ""}{search ? " found" : ""}</p>
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <Button onClick={() => transactionSheet.openAdd()} className="hover:shadow-lg transition-all duration-300 flex-1 sm:flex-none" data-tutorial="add-transaction-button">
              <Plus className="h-4 w-4 mr-2" />
              Add transaction
            </Button>
            <Button onClick={() => setShowImport(true)} variant="outline" aria-label="Import a bank statement">
              <FileUp className="h-4 w-4" />
              <span className="ml-2">Import</span>
            </Button>
            <Button onClick={handleExportData} disabled={exporting} variant="outline" aria-label="Export to CSV">
              <Download className="h-4 w-4" />
              <span className="ml-2 hidden sm:inline">{exporting ? "Exporting..." : "Export"}</span>
            </Button>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 pointer-events-none", mutedText)} />
          <Input
            type="text"
            enterKeyHint="search"
            aria-label="Search transactions"
            placeholder="Search descriptions and notes"
            className="pl-9 pr-9 h-10"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
          {searchText && (
            <button type="button" aria-label="Clear search" onClick={() => setSearchText("")} className={cn("absolute right-3 top-1/2 -translate-y-1/2", mutedText)}>
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Pay month, replaced by "every month" while searching */}
        {search ? (
          <p className={cn("text-xs sm:text-sm", mutedText)}>Searching every month for "{search}"</p>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-xl border glass-card px-1 py-1">
            <Button variant="ghost" size="icon" aria-label="Previous pay month" onClick={() => setCycleOffset(cycleOffset - 1)}>
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <div className="text-center min-w-0">
              <p className="text-sm font-semibold truncate">{formatPayCycle(cycle)}</p>
              <p className={cn("text-xs", mutedText)}>
                {cycleOffset === 0 ? "This pay month" : cycleOffset === -1 ? "Last pay month" : `${-cycleOffset} pay months ago`}
              </p>
            </div>
            <div className="flex items-center">
              {cycleOffset < -1 && (
                <Button variant="ghost" size="sm" className="text-xs px-2" onClick={() => setCycleOffset(0)}>Today</Button>
              )}
              <Button variant="ghost" size="icon" aria-label="Next pay month" disabled={cycleOffset >= 0} onClick={() => setCycleOffset(cycleOffset + 1)}>
                <ChevronRight className="h-5 w-5" />
              </Button>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap gap-2">
          <Button variant={filterTransactionType === "" ? "default" : "outline"} size="sm" onClick={() => setFilterTransactionType("")}>All</Button>
          <Button variant={filterTransactionType === "income" ? "default" : "outline"} size="sm" onClick={() => setFilterTransactionType("income")}>Income</Button>
          <Button variant={filterTransactionType === "expense" ? "default" : "outline"} size="sm" onClick={() => setFilterTransactionType("expense")}>Expenses</Button>
          <select className={cn("flex rounded-md border px-3 py-1 text-sm shadow-sm flex-1 sm:flex-none", "glass-input")} value={filterTransactionCategory} onChange={(e) => setFilterTransactionCategory(e.target.value)}>
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {transactions.length > 0 && (
            <Button variant={selecting ? "default" : "outline"} size="sm" onClick={() => (selecting ? stopSelecting() : setSelecting(true))} aria-pressed={selecting}>
              <CheckSquare className="h-4 w-4 mr-1" />
              Select
            </Button>
          )}
        </div>

        {/* Transactions list */}
        <Card className="mobile-card">
          <CardContent className="p-0">
            {transactions.length === 0 ? (
              transactionsLoaded && renderNoTransactions()
            ) : (
              <div>
                {groupByDay(transactions).map((group) => (
                  <section key={group.date} aria-label={dayLabel(group.date)}>
                    <div className={cn("flex items-center justify-between gap-2 px-4 lg:px-6 py-1.5 text-xs font-semibold border-b glass-divider", theme === "light" ? "bg-[#E6E0D6]/40" : "bg-white/5", mutedText)}>
                      <span>{dayLabel(group.date)}</span>
                      <span className="flex gap-2">
                        {group.received > 0 && <span className={theme === "light" ? "text-[#3E7A5E]" : "text-[#A8D5BA]"}>+{formatCurrency(group.received)}</span>}
                        {group.spent > 0 && <span>-{formatCurrency(group.spent)}</span>}
                      </span>
                    </div>
                    <div className="divide-y">
                      {group.transactions.map(renderTransactionRow)}
                    </div>
                  </section>
                ))}
              </div>
            )}
            {count > TRANSACTIONS_PAGE_SIZE && renderTransactionPaging()}
          </CardContent>
        </Card>
        {transactions.length > 0 && !selecting && (
          <p className={cn("sm:hidden text-center text-xs", mutedText)}>Tap a transaction to change it, or swipe it left to delete</p>
        )}
        {selecting && renderBulkBar()}
        <ImportStatementDialog open={showImport} onOpenChange={setShowImport} categories={categories} />
      </div>
    </div>
  )
}
