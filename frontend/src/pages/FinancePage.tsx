import { useState, useEffect } from "react"
import ScrollIntoViewAnchor from "@/components/ScrollIntoViewAnchor"
import { Plus, Trash2, Tags, Edit2, PiggyBank, Target, Sparkles, Download, Tag as TagIcon, Repeat, Banknote, ArrowLeftRight, ChevronDown } from "lucide-react"
import { IconChip } from "@/components/ui/icon-chip"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import TagInput from "@/components/ui/tag-input"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import BudgetDetailModal from "@/components/budgets/BudgetDetailModal"
import SectionTabs, { type SectionTab } from "@/components/SectionTabs"
import RecurringPage from "@/pages/RecurringPage"
import IncomePage from "@/pages/IncomePage"
import CategoryRulesCard from "@/components/CategoryRulesCard"
import { useTabParam } from "@/hooks/useTabParam"
import {
  transactionsApi,
  categoriesApi,
  budgetsApi,
  tagsApi,
  accountsApi,
  type Transaction,
  type Category,
  type Budget,
  type PopularTag,
  type AccountMember,
} from "@/lib/api"
import { useAccount } from "@/contexts/AccountContext"
import { formatCurrency, formatDate, toCsv, todayLocal, toneStyle } from "@/lib/utils"
import { useTheme } from "@/contexts/ThemeContext"
import { cn } from "@/lib/utils"

const COLOUR_OPTIONS = [
  { label: "Green", value: "#6BAF92" },
  { label: "Sage", value: "#88B39B" },
  { label: "Gold", value: "#D9B44A" },
  { label: "Terracotta", value: "#C97C5D" },
  { label: "Dusk blue", value: "#5E93B5" },
  { label: "Plum", value: "#9C6FA0" },
  { label: "Sand", value: "#B5AD9F" },
  { label: "Slate", value: "#6C7A73" },
]

const EXPORT_ROW_LIMIT = 10000
const TRANSACTIONS_PAGE_SIZE = 50

type FinanceTab = "budgets" | "bills" | "income" | "categories" | "transactions"

// The budgets section groups everything about planning; transactions is a page
// of its own
const SECTION_TABS: Record<"budgets" | "transactions", SectionTab<FinanceTab>[]> = {
  budgets: [
    { id: "budgets", label: "Budgets", icon: PiggyBank },
    { id: "bills", label: "Bills", icon: Repeat },
    { id: "income", label: "Income", icon: Banknote },
    { id: "categories", label: "Categories", icon: Tags },
  ],
  transactions: [{ id: "transactions", label: "Transactions", icon: Target }],
}

function isLinkedTransaction(t: Transaction): boolean {
  return Boolean(t.savings_allocation_id || t.credit_payment_id)
}

interface FinancePageProps {
  section: "budgets" | "transactions"
}

export default function FinancePage({ section }: FinancePageProps) {
  const { theme } = useTheme()
  const tabs = SECTION_TABS[section]
  const [activeTab, setActiveTab] = useTabParam(tabs.map((tab) => tab.id))
  const { accountId } = useAccount()

  // Pending deletion - nothing is removed until the user confirms in the dialog
  const [itemToDelete, setItemToDelete] = useState<{ kind: "category" | "budget" | "transaction"; id: number; name: string } | null>(null)
  
  // Categories state
  const [categories, setCategories] = useState<Category[]>([])
  const [showCategoryForm, setShowCategoryForm] = useState(false)
  const [filterType, setFilterType] = useState<string>("")
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [categoryForm, setCategoryForm] = useState({
    name: "",
    type: "expense" as "income" | "expense",
    colour: "#6BAF92",
    icon: "",
  })
  
  // Budgets state
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [showBudgetForm, setShowBudgetForm] = useState(false)
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null)
  const [selectedBudget, setSelectedBudget] = useState<Budget | null>(null)
  const [triggeringBudgetId, setTriggeringBudgetId] = useState<number | null>(null)
  const [budgetForm, setBudgetForm] = useState({
    name: "",
    amount: "",
    category_id: "",
    period: "monthly",
    start_date: todayLocal(),
    end_date: "",
  })
  
  // Transactions state
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [popularTags, setPopularTags] = useState<PopularTag[]>([])
  const [count, setCount] = useState(0)
  const [transactionPage, setTransactionPage] = useState(0)
  // People on the account, to show who added each transaction when shared
  const [members, setMembers] = useState<AccountMember[]>([])
  const [showTransactionForm, setShowTransactionForm] = useState(false)
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null)
  // Budget, account, notes and tags are folded away on phones to keep the form short
  const [showMoreDetails, setShowMoreDetails] = useState(false)
  const [filterTransactionType, setFilterTransactionType] = useState<string>("")
  const [filterTransactionCategory, setFilterTransactionCategory] = useState<string>("")
  const [exporting, setExporting] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null)
  const [transactionForm, setTransactionForm] = useState({
    amount: "",
    type: "expense" as "income" | "expense",
    description: "",
    date: todayLocal(),
    category_id: "",
    budget_id: "",
    notes: "",
    tags: [] as string[],
    account_type: "checking" as "checking" | "savings",
  })


  useEffect(() => {
    if (accountId) {
      loadCategories()
      loadBudgets()
      loadTransactions()
      loadPopularTags()
      accountsApi.members().then((response) => setMembers(response.data || [])).catch(() => setMembers([]))
    }
  }, [accountId])

  useEffect(() => {
    if (accountId) {
      loadTransactions(0)
    }
    // A new filter starts again from the first page
    setTransactionPage(0)
  }, [filterTransactionType, filterTransactionCategory])

  // Bills change budget amounts, so refresh budgets when coming back to them
  useEffect(() => {
    if (accountId && activeTab === "budgets") loadBudgets()
  }, [activeTab])

  function showMessage(type: "success" | "error", text: string) {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 4000)
  }

  function getErrorMessage(error: unknown, fallback: string): string {
    return error instanceof Error && error.message ? error.message : fallback
  }


  async function loadCategories() {
    if (!accountId) return
    try {
      const response = await categoriesApi.list(accountId)
      setCategories(response.data || [])
    } catch (error) {
      console.error("Failed to load categories")
    }
  }

  async function loadBudgets() {
    if (!accountId) return
    try {
      const response = await budgetsApi.list(accountId)
      setBudgets(response.data || [])
    } catch (error) {
      console.error("Failed to load budgets")
    }
  }

  async function loadTransactions(page = transactionPage) {
    if (!accountId) return
    try {
      const params: Record<string, string> = {}
      if (filterTransactionType) params.type = filterTransactionType
      if (filterTransactionCategory) params.category_id = filterTransactionCategory
      params.limit = String(TRANSACTIONS_PAGE_SIZE)
      params.offset = String(page * TRANSACTIONS_PAGE_SIZE)
      const response = await transactionsApi.list(accountId, params)
      setTransactions(response.data || [])
      setCount(response.count)
    } catch (error) {
      console.error("Failed to load data", error)
      setMessage({ type: "error", text: error instanceof Error ? `Could not load transactions: ${error.message}` : "Could not load transactions" })
    }
  }

  function goToTransactionPage(page: number) {
    setTransactionPage(page)
    loadTransactions(page)
  }

  function getMemberName(userID?: number): string | null {
    if (!userID || members.length < 2) return null
    const member = members.find((m) => m.id === userID)
    return member ? member.first_name || member.email : null
  }

  async function loadPopularTags() {
    if (!accountId) return
    try {
      const response = await tagsApi.popular(accountId)
      setPopularTags(response.data || [])
    } catch (error) {
      console.error("Failed to load popular tags")
    }
  }

  // Category functions
  async function handleCategorySubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!accountId) return

    try {
      if (editingCategory) {
        await categoriesApi.update(editingCategory.id, {
          name: categoryForm.name,
          type: categoryForm.type,
          colour: categoryForm.colour || undefined,
          icon: categoryForm.icon || undefined,
        })
        setEditingCategory(null)
      } else {
        await categoriesApi.create({
          account_id: accountId,
          name: categoryForm.name,
          type: categoryForm.type,
          colour: categoryForm.colour,
          icon: categoryForm.icon,
        })
      }
    } catch (error) {
      showMessage("error", getErrorMessage(error, "Could not save the category"))
      return
    }

    setCategoryForm({ name: "", type: "expense", colour: "#6BAF92", icon: "" })
    setShowCategoryForm(false)
    loadCategories()
  }

  async function handleDeleteCategory(id: number) {
    if (!accountId) return
    try {
      await categoriesApi.delete(id)
      loadCategories()
    } catch (error) {
      showMessage("error", getErrorMessage(error, "Failed to delete category"))
    }
  }

  function handleEditCategory(category: Category) {
    setEditingCategory(category)
    setCategoryForm({
      name: category.name,
      type: category.type,
      colour: category.colour || "#6BAF92",
      icon: category.icon || "",
    })
    setShowCategoryForm(true)
  }

  // Budget functions
  async function handleBudgetSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!accountId) return

    try {
      if (editingBudget) {
        await budgetsApi.update(editingBudget.id, {
          name: budgetForm.name,
          amount: budgetForm.amount,
          category_id: parseInt(budgetForm.category_id),
          period: budgetForm.period as "monthly" | "weekly" | "yearly",
          start_date: budgetForm.start_date,
          // An empty end date removes it
          end_date: budgetForm.end_date,
        })
      } else {
        await budgetsApi.create({
          account_id: accountId,
          category_id: parseInt(budgetForm.category_id),
          name: budgetForm.name,
          amount: budgetForm.amount,
          period: budgetForm.period,
          start_date: budgetForm.start_date,
          end_date: budgetForm.end_date || undefined,
        })
      }
    } catch (error) {
      showMessage("error", getErrorMessage(error, "Could not save the budget"))
      return
    }

    resetBudgetForm()
    loadBudgets()
  }

  function resetBudgetForm() {
    setBudgetForm({
      name: "",
      amount: "",
      category_id: "",
      period: "monthly",
      start_date: todayLocal(),
      end_date: "",
    })
    setEditingBudget(null)
    setShowBudgetForm(false)
  }

  function handleAddBudgetClick() {
    if (showBudgetForm && !editingBudget) {
      resetBudgetForm()
      return
    }
    resetBudgetForm()
    setShowBudgetForm(true)
  }

  async function handleDeleteBudget(id: number) {
    if (!accountId) return
    try {
      await budgetsApi.delete(id)
      loadBudgets()
    } catch (error) {
      showMessage("error", getErrorMessage(error, "Failed to delete budget"))
    }
  }

  function handleEditBudget(budget: Budget) {
    setEditingBudget(budget)
    setBudgetForm({
      name: budget.name,
      amount: budget.amount,
      category_id: String(budget.category_id),
      period: budget.period,
      start_date: budget.start_date.split("T")[0],
      end_date: budget.end_date ? budget.end_date.split("T")[0] : "",
    })
    setShowBudgetForm(true)
  }

  function handleBudgetClick(budget: Budget) {
    setSelectedBudget(budget)
  }

  async function handleTriggerBudgetRecurring(budget: Budget) {
    setTriggeringBudgetId(budget.id)
    try {
      const response = await budgetsApi.triggerRecurring(budget.id)
      const created = response.data?.created?.length || 0
      showMessage("success", created === 0 ? "Every bill is already captured this month" : `Captured ${created} bill${created === 1 ? "" : "s"} for ${budget.name}`)
      loadBudgets()
      loadTransactions()
    } catch {
      showMessage("error", "Could not capture the bills")
    } finally {
      setTriggeringBudgetId(null)
    }
  }

  function getProgressPercentage(budget: Budget): number {
    if (!budget.spent) return 0
    const spent = parseFloat(budget.spent)
    const amount = parseFloat(budget.amount)
    return amount > 0 ? Math.min((spent / amount) * 100, 100) : 0
  }

  function getProgressIcon(percentage: number) {
    if (percentage >= 90) return <Sparkles className="h-4 w-4" />
    return <Target className="h-4 w-4" />
  }

  // Red only once a budget is overspent: a budget made up of bills is
  // expected to reach 100% once they are all captured
  function getProgressColour(budget: Budget, percentage: number): string {
    const remaining = budget.remaining ? parseFloat(budget.remaining) : parseFloat(budget.amount)
    if (remaining < 0) return "gradient-danger"
    if (percentage >= 85 && budget.recurring_count === 0) return "gradient-warning"
    return "gradient-success"
  }

  // Transaction functions
  function handleTransactionBudgetChange(budgetId: string) {
    const budget = budgets.find((b) => String(b.id) === budgetId)
    // Picking a budget fills in its category when none is chosen yet so the
    // transaction is categorised consistently
    setTransactionForm({
      ...transactionForm,
      budget_id: budgetId,
      category_id: transactionForm.category_id || (budget ? String(budget.category_id) : ""),
    })
  }

  function closeTransactionForm() {
    setTransactionForm({
      amount: "",
      type: "expense",
      description: "",
      date: todayLocal(),
      category_id: "",
      budget_id: "",
      notes: "",
      tags: [],
      account_type: "checking",
    })
    setEditingTransaction(null)
    setShowMoreDetails(false)
    setShowTransactionForm(false)
  }

  function handleEditTransaction(t: Transaction) {
    const tags: string[] = t.tags ? JSON.parse(t.tags) : []
    setTransactionForm({
      amount: String(t.amount),
      type: t.type,
      description: t.description || "",
      date: t.date.slice(0, 10),
      category_id: t.category_id ? String(t.category_id) : "",
      budget_id: t.budget_id ? String(t.budget_id) : "",
      notes: t.notes || "",
      tags,
      account_type: t.account_type || "checking",
    })
    setEditingTransaction(t)
    setShowMoreDetails(Boolean(t.budget_id || t.notes || tags.length > 0 || t.account_type === "savings"))
    setShowTransactionForm(true)
  }

  async function handleTransactionSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!accountId) return

    const shared = {
      description: transactionForm.description,
      date: transactionForm.date,
      notes: transactionForm.notes,
      tags: JSON.stringify(transactionForm.tags),
    }
    try {
      if (editingTransaction) {
        // 0 clears the category or budget; savings and credit transactions
        // keep their money fields, which only change from their own page
        await transactionsApi.update(editingTransaction.id, {
          ...shared,
          category_id: transactionForm.category_id ? parseInt(transactionForm.category_id) : 0,
          budget_id: transactionForm.budget_id ? parseInt(transactionForm.budget_id) : 0,
          ...(isLinkedTransaction(editingTransaction) ? {} : {
            amount: transactionForm.amount,
            type: transactionForm.type,
            account_type: transactionForm.account_type,
          }),
        })
      } else {
        await transactionsApi.create({
          ...shared,
          account_id: accountId,
          category_id: transactionForm.category_id ? parseInt(transactionForm.category_id) : undefined,
          budget_id: transactionForm.budget_id ? parseInt(transactionForm.budget_id) : undefined,
          amount: transactionForm.amount,
          type: transactionForm.type,
          account_type: transactionForm.account_type,
        })
      }
    } catch (error) {
      showMessage("error", getErrorMessage(error, "Could not save the transaction"))
      return
    }

    closeTransactionForm()
    loadTransactions()
    loadBudgets()
  }

  async function handleDeleteTransaction(id: number) {
    if (!accountId) return
    try {
      await transactionsApi.delete(id)
      if (editingTransaction?.id === id) closeTransactionForm()
      loadTransactions()
      loadBudgets()
    } catch (error) {
      showMessage("error", getErrorMessage(error, "Failed to delete transaction"))
    }
  }

  function handleConfirmDelete() {
    if (!itemToDelete) return
    if (itemToDelete.kind === "category") handleDeleteCategory(itemToDelete.id)
    if (itemToDelete.kind === "budget") handleDeleteBudget(itemToDelete.id)
    if (itemToDelete.kind === "transaction") handleDeleteTransaction(itemToDelete.id)
  }

  function getDeleteDescription(): string {
    if (!itemToDelete) return ""
    const label = itemToDelete.name ? `"${itemToDelete.name}"` : `this ${itemToDelete.kind}`
    switch (itemToDelete.kind) {
      case "category":
        return `Are you sure you want to delete ${label}? Transactions and budgets using it will keep their history but lose the category.`
      case "budget":
        return `Are you sure you want to delete ${label}? Its bills will be removed too. Transactions already captured are kept.`
      default:
        return `Are you sure you want to delete ${label}? This will update any budget it counted towards.`
    }
  }

  async function handleExportData() {
    if (!accountId) return
    setExporting(true)
    try {
      // The list endpoint returns 50 rows by default, so ask for every row in
      // the current view
      const response = await transactionsApi.list(accountId, {
        type: filterTransactionType,
        category_id: filterTransactionCategory,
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
      setMessage({ type: "success", text: "Transactions exported successfully" })
    } catch (error) {
      console.error("Failed to export data", error)
      setMessage({ type: "error", text: "Failed to export transactions" })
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

  const incomeCategories = categories.filter((c) => c.type === "income")
  const expenseCategories = categories.filter((c) => c.type === "expense")

  return (
    <div className={cn("space-y-6 px-2 sm:px-4", section === "budgets" ? "tone-terracotta" : "tone-sky")}>
      {section === "budgets" && (
        <>
          <div>
            <h1 className={cn("text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-3", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
              <IconChip icon={PiggyBank} size="lg" />
              Budgets and bills
            </h1>
            <p className={cn("text-sm sm:text-base mt-2", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Plan your month: what comes in, the bills that go out, and limits for the rest.</p>
          </div>
          <SectionTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />
        </>
      )}

      {message && (
        <div className={cn("p-3 rounded-lg text-sm", message.type === "success" ? theme === "light" ? "bg-[#6BAF92]/20 text-[#6BAF92]" : "bg-[#6BAF92]/20 text-[#88B39B]" : "bg-red-500/20 text-red-400")}>
          {message.text}
        </div>
      )}

      {/* Categories Section */}
      {activeTab === "categories" && (
        <div className="space-y-4 sm:space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2" data-tutorial="categories-page">
            <div>
              <h2 className={cn("text-lg sm:text-xl font-semibold", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>Categories</h2>
              <p className={cn("text-xs sm:text-sm", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Organise your transactions</p>
            </div>
            <Button onClick={() => setShowCategoryForm(!showCategoryForm)} size="sm" className="w-full sm:w-auto">
              <Plus className="h-4 w-4 mr-2" />
              Add category
            </Button>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-2">
            <Button variant={filterType === "" ? "default" : "outline"} size="sm" onClick={() => setFilterType("")}>All</Button>
            <Button variant={filterType === "income" ? "default" : "outline"} size="sm" onClick={() => setFilterType("income")}>Income</Button>
            <Button variant={filterType === "expense" ? "default" : "outline"} size="sm" onClick={() => setFilterType("expense")}>Expense</Button>
          </div>

          {/* Add/Edit category form */}
          {showCategoryForm && <ScrollIntoViewAnchor trigger={editingCategory?.id ?? "new"} />}
          {showCategoryForm && (
            <Card className={cn("border", "glass-card")}>
              <CardHeader>
                <CardTitle className={cn("text-base sm:text-lg", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
                  {editingCategory ? "Edit category" : "New category"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCategorySubmit} className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-2">
                    <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Name</label>
                    <Input placeholder="e.g. Groceries" value={categoryForm.name} onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })} required />
                  </div>
                  <div className="space-y-2">
                    <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Type</label>
                    <select className={cn("flex h-9 w-full rounded-md border px-3 py-1 text-sm shadow-sm", "glass-input")} value={categoryForm.type} onChange={(e) => setCategoryForm({ ...categoryForm, type: e.target.value as "income" | "expense" })}>
                      <option value="expense">Expense</option>
                      <option value="income">Income</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Colour</label>
                    <div className="flex gap-1.5 flex-wrap items-center">
                      {COLOUR_OPTIONS.map((c) => (
                        <button key={c.value} type="button" className={`h-7 w-7 rounded-full border-2 transition-all ${categoryForm.colour === c.value ? "border-foreground scale-110" : "border-transparent"}`} style={{ backgroundColor: c.value }} onClick={() => setCategoryForm({ ...categoryForm, colour: c.value })} title={c.label} />
                      ))}
                      <input type="color" value={categoryForm.colour} onChange={(e) => setCategoryForm({ ...categoryForm, colour: e.target.value })} className="h-7 w-7 rounded-full border-2 cursor-pointer overflow-hidden" title="Custom color" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Icon (emoji)</label>
                    <Input placeholder="e.g. 🛒" value={categoryForm.icon} onChange={(e) => setCategoryForm({ ...categoryForm, icon: e.target.value })} maxLength={4} />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4 flex gap-2">
                    <Button type="submit">{editingCategory ? "Update category" : "Save category"}</Button>
                    <Button type="button" variant="outline" onClick={() => { setShowCategoryForm(false); setEditingCategory(null); setCategoryForm({ name: "", type: "expense", colour: "#6BAF92", icon: "" }) }}>Cancel</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Categories */}
          {categories.length === 0 ? (
            <div className="text-center py-16">
              <Tags className={cn("h-12 w-12 mx-auto mb-4", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")} />
              <h2 className={cn("text-lg font-semibold mb-1", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>No categories yet</h2>
              <p className={cn("text-sm", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Create categories to organise your transactions.</p>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2" data-tutorial="categories-list">
              {/* Income categories */}
              {(filterType === "" || filterType === "income") && incomeCategories.length > 0 && (
                <Card className={cn("border", "glass-card")}>
                  <CardHeader>
                    <CardTitle className={cn("text-base flex items-center gap-2", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
                      <Badge variant="default" className="text-xs">Income</Badge>
                      <span>{incomeCategories.length} categories</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {incomeCategories.map((cat) => (
                        <div key={cat.id} className={cn("flex items-center justify-between p-3 rounded-md border transition-colors", theme === "light" ? "border-[#E6E0D6] hover:bg-[#6BAF92]/20" : "border-[#38352F] hover:bg-[#6BAF92]/20")}>
                          <div className="flex items-center gap-3">
                            <div className="h-8 w-8 rounded-full flex items-center justify-center text-sm" style={{ backgroundColor: cat.colour || "#6BAF92" }}>{cat.icon || cat.name[0]}</div>
                            <span className={cn("text-sm font-medium", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>{cat.name}</span>
                          </div>
                          <div className="flex gap-1">
                            <Button variant="ghost" size="icon" className={cn(theme === "light" ? "text-[#6C7A73] hover:text-[#1F2A24]" : "text-[#B5AD9F] hover:text-[#EDEBE6]")} onClick={() => handleEditCategory(cat)}><Edit2 className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" className={cn(theme === "light" ? "text-[#6C7A73] hover:text-red-400" : "text-[#B5AD9F] hover:text-red-400")} onClick={() => setItemToDelete({ kind: "category", id: cat.id, name: cat.name })}><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Expense categories */}
              {(filterType === "" || filterType === "expense") && expenseCategories.length > 0 && (
                <Card className={cn("border", "glass-card")}>
                  <CardHeader>
                    <CardTitle className={cn("text-base flex items-center gap-2", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
                      <Badge variant="destructive" className="text-xs">Expense</Badge>
                      <span>{expenseCategories.length} categories</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {expenseCategories.map((cat) => (
                        <div key={cat.id} className={cn("flex items-center justify-between p-3 rounded-md border transition-colors", theme === "light" ? "border-[#E6E0D6] hover:bg-[#6BAF92]/20" : "border-[#38352F] hover:bg-[#6BAF92]/20")}>
                          <div className="flex items-center gap-3">
                            <div className="h-8 w-8 rounded-full flex items-center justify-center text-sm text-white" style={{ backgroundColor: cat.colour || "#C97C5D" }}>{cat.icon || cat.name[0]}</div>
                            <span className={cn("text-sm font-medium", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>{cat.name}</span>
                          </div>
                          <div className="flex gap-1">
                            <Button variant="ghost" size="icon" className={cn(theme === "light" ? "text-[#6C7A73] hover:text-[#1F2A24]" : "text-[#B5AD9F] hover:text-[#EDEBE6]")} onClick={() => handleEditCategory(cat)}><Edit2 className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" className={cn(theme === "light" ? "text-[#6C7A73] hover:text-red-400" : "text-[#B5AD9F] hover:text-red-400")} onClick={() => setItemToDelete({ kind: "category", id: cat.id, name: cat.name })}><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === "categories" && categories.length > 0 && (
        <CategoryRulesCard categories={categories} onApplied={loadTransactions} />
      )}

      {/* Budgets Section */}
      {activeTab === "budgets" && (
        <div className="space-y-4 sm:space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2" data-tutorial="budgets-page">
            <div>
              <h2 className={cn("text-lg sm:text-xl font-semibold", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>Budgets</h2>
              <p className={cn("text-xs sm:text-sm", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Track your spending limits</p>
            </div>
            <Button onClick={handleAddBudgetClick} size="sm" className="w-full sm:w-auto">
              <Plus className="h-4 w-4 mr-2" />
              Add budget
            </Button>
          </div>

          {/* Add/Edit budget form */}
          {showBudgetForm && <ScrollIntoViewAnchor trigger={editingBudget?.id ?? "new"} />}
          {showBudgetForm && (
            <Card className={cn("border hover:transition-all duration-200", "glass-card glass-hover")}>
              <CardHeader>
                <CardTitle className={theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"}>{editingBudget ? "Edit budget" : "New budget"}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleBudgetSubmit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-2">
                    <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Name</label>
                    <Input placeholder="e.g. Monthly groceries" value={budgetForm.name} onChange={(e) => setBudgetForm({ ...budgetForm, name: e.target.value })} required />
                  </div>
                  <div className="space-y-2">
                    <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Amount</label>
                    <Input type="number" step="0.01" placeholder="0.00" value={budgetForm.amount} onChange={(e) => setBudgetForm({ ...budgetForm, amount: e.target.value })} disabled={editingBudget?.amount_from_recurring} required />
                    <p className={cn("text-xs", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
                      {editingBudget?.amount_from_recurring ? "Set by this budget's bills" : "Replaced by the total of this budget's bills once you add any"}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Category</label>
                    <select className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm" value={budgetForm.category_id} onChange={(e) => setBudgetForm({ ...budgetForm, category_id: e.target.value })} required>
                      <option value="">Select category</option>
                      {expenseCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Period</label>
                    <select className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm" value={budgetForm.period} onChange={(e) => setBudgetForm({ ...budgetForm, period: e.target.value })}>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Start date</label>
                    <Input type="date" value={budgetForm.start_date} onChange={(e) => setBudgetForm({ ...budgetForm, start_date: e.target.value })} required />
                  </div>
                  <div className="space-y-2">
                    <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>End date (optional)</label>
                    <Input type="date" value={budgetForm.end_date} onChange={(e) => setBudgetForm({ ...budgetForm, end_date: e.target.value })} />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3 flex gap-2">
                    <Button type="submit">{editingBudget ? "Update budget" : "Save budget"}</Button>
                    <Button type="button" variant="outline" onClick={resetBudgetForm}>Cancel</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Budgets grid */}
          {budgets.length === 0 ? (
            <div className="text-center py-16">
              <PiggyBank className={cn("h-12 w-12 mx-auto mb-4", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")} />
              <h2 className={cn("text-lg font-semibold mb-1", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>No budgets yet</h2>
              <p className={cn("text-sm", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Create a budget to start tracking your spending.</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3" data-tutorial="budgets-list">
              {budgets.map((budget) => {
                const percentage = getProgressPercentage(budget)
                const spent = budget.spent ? parseFloat(budget.spent) : 0
                const remaining = budget.remaining ? parseFloat(budget.remaining) : parseFloat(budget.amount)
                // The bar stops at 100%, the figure shows how far over it went
                const usedPercentage = parseFloat(budget.amount) > 0 ? (spent / parseFloat(budget.amount)) * 100 : 0

                return (
                  <Card key={budget.id} style={toneStyle(budget.category?.colour)} className={cn("border hover:transition-all duration-200 group cursor-pointer", "glass-card glass-hover tone-wash")}>
                    <CardHeader className="flex flex-row items-start justify-between pb-2 cursor-pointer" onClick={() => handleBudgetClick(budget)}>
                      <div className="flex items-center gap-2 min-w-0">
                        <div className={cn("p-2 rounded-lg text-white transition-colors duration-200", remaining >= 0 ? (theme === "light" ? "bg-[#6BAF92]" : "bg-[#6BAF92]") : percentage >= 90 ? "bg-red-500" : theme === "light" ? "bg-[#C97C5D]" : "bg-[#B46B52]")}>
                          {getProgressIcon(percentage)}
                        </div>
                        <div>
                          <CardTitle className={cn("text-base transition-colors", theme === "light" ? "group-hover:text-[#6BAF92]" : "group-hover:text-[#88B39B]")}>{budget.name}</CardTitle>
                          <p className={cn("text-xs mt-1", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>{[budget.category?.name !== budget.name && budget.category?.name, budget.period].filter(Boolean).join(" · ")}</p>
                        </div>
                      </div>
                      <div className="flex gap-1 items-center flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                        <Button variant="ghost" size="icon" className={cn(theme === "light" ? "text-[#6C7A73] hover:text-[#6BAF92]" : "text-[#B5AD9F] hover:text-[#88B39B]", "-mt-1")} onClick={() => handleEditBudget(budget)}>
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className={cn(theme === "light" ? "text-[#6C7A73] hover:text-red-400" : "text-[#B5AD9F] hover:text-red-400", "-mt-1")} onClick={() => setItemToDelete({ kind: "budget", id: budget.id, name: budget.name })}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 cursor-pointer" onClick={() => handleBudgetClick(budget)}>
                      <div className="flex justify-between text-sm">
                        <span className={cn(theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>{formatCurrency(spent)} spent</span>
                        <span className="font-medium">{formatCurrency(budget.amount)}</span>
                      </div>
                      <div className={cn("h-4 rounded-full overflow-hidden", "progress-track")}>
                        <div className={`h-full rounded-full transition-all duration-700 ease-out ${getProgressColour(budget, percentage)} progress-bar-fill`} style={{ width: `${percentage}%` }} />
                      </div>
                      <div className="flex items-center justify-between">
                        <p className={cn("text-sm font-medium", remaining >= 0 ? (theme === "light" ? "text-[#6BAF92]" : "text-[#A8D5BA]") : "text-red-400")}>
                          {remaining >= 0 ? `${formatCurrency(remaining)} remaining` : `${formatCurrency(Math.abs(remaining))} over budget`}
                        </p>
                        <div className={cn("text-xs", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>{usedPercentage.toFixed(0)}% used</div>
                      </div>
                      {budget.recurring_count > 0 && (
                        <div className="flex items-center justify-between gap-2">
                          <p className={cn("text-xs flex items-center gap-1", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
                            <Repeat className="h-3 w-3" />
                            {budget.recurring_due === 0
                              ? `All ${budget.recurring_count} recurring captured`
                              : `${budget.recurring_count - budget.recurring_due} of ${budget.recurring_count} recurring captured`}
                          </p>
                          {budget.recurring_due > 0 && (
                            <Button
                              variant="outline"
                              size="sm"
                              className={cn("h-7 px-2 text-xs flex-shrink-0", theme === "light" ? "border-[#D9B44A] text-[#8A6D1F] hover:bg-[#D9B44A]/20" : "border-[#C9A24A] text-[#C9A24A] hover:bg-[#C9A24A]/20")}
                              disabled={triggeringBudgetId !== null}
                              onClick={(e) => {
                                e.stopPropagation()
                                handleTriggerBudgetRecurring(budget)
                              }}
                              title="Capture this month's bills that are still due"
                            >
                              <Repeat className="h-3 w-3 mr-1" />
                              {budget.recurring_due} due
                            </Button>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Bills Section */}
      {activeTab === "bills" && <RecurringPage onChanged={loadBudgets} />}

      {/* Income Section */}
      {activeTab === "income" && <IncomePage />}

      {/* Transactions Section */}
      {activeTab === "transactions" && (
        <div className="space-y-3 xs:space-y-4 sm:space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2" data-tutorial="transactions-page">
            <div>
              <h1 className={cn("text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-3", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
                <IconChip icon={ArrowLeftRight} size="lg" />
                Transactions
              </h1>
              <p className={cn("text-xs sm:text-sm mt-2", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>{count} transaction{count !== 1 ? "s" : ""}</p>
            </div>
            <div className="flex gap-2 w-full sm:w-auto">
              <Button onClick={() => showTransactionForm ? closeTransactionForm() : setShowTransactionForm(true)} className="hover:shadow-lg transition-all duration-300 flex-1 sm:flex-none" data-tutorial="add-transaction-button">
                <Plus className="h-4 w-4 mr-2" />
                Add transaction
              </Button>
              <Button onClick={handleExportData} disabled={exporting} variant="outline">
                <Download className="h-4 w-4" />
                <span className="ml-2">{exporting ? "Exporting..." : "Export"}</span>
              </Button>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-2">
            <Button variant={filterTransactionType === "" ? "default" : "outline"} size="sm" onClick={() => setFilterTransactionType("")}>All</Button>
            <Button variant={filterTransactionType === "income" ? "default" : "outline"} size="sm" onClick={() => setFilterTransactionType("income")}>Income</Button>
            <Button variant={filterTransactionType === "expense" ? "default" : "outline"} size="sm" onClick={() => setFilterTransactionType("expense")}>Expenses</Button>
            <select className={cn("flex rounded-md border px-3 py-1 text-sm shadow-sm flex-1 sm:flex-none", "glass-input")} value={filterTransactionCategory} onChange={(e) => setFilterTransactionCategory(e.target.value)}>
              <option value="">All Categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          {/* Add or edit transaction form */}
          {showTransactionForm && <ScrollIntoViewAnchor trigger={editingTransaction?.id ?? "new"} />}
          {showTransactionForm && (
            <Card>
              <CardHeader className="px-4 py-3 sm:px-6 sm:py-4">
                <CardTitle className="text-base sm:text-lg">{editingTransaction ? "Edit transaction" : "New transaction"}</CardTitle>
              </CardHeader>
              <CardContent className="px-4 py-3 sm:px-6 sm:py-4">
                <form onSubmit={handleTransactionSubmit} className="space-y-4">
                  {editingTransaction && isLinkedTransaction(editingTransaction) && (
                    <p className={cn("text-xs sm:text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>This records a savings or credit movement, so its amount can only change from the Savings and credit page.</p>
                  )}
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label="Type">
                    {(["expense", "income"] as const).map((type) => (
                      <Button
                        key={type}
                        type="button"
                        variant={transactionForm.type === type ? "default" : "outline"}
                        aria-pressed={transactionForm.type === type}
                        disabled={Boolean(editingTransaction && isLinkedTransaction(editingTransaction))}
                        onClick={() => setTransactionForm({ ...transactionForm, type, category_id: "", budget_id: "" })}
                      >
                        {type === "expense" ? "Expense" : "Income"}
                      </Button>
                    ))}
                  </div>
                  <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-2">
                      <label htmlFor="transaction-amount" className={cn("text-xs sm:text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Amount</label>
                      <Input id="transaction-amount" type="number" step="0.01" min="0.01" placeholder="0.00" className="h-11 text-lg font-semibold" value={transactionForm.amount} onChange={(e) => setTransactionForm({ ...transactionForm, amount: e.target.value })} disabled={Boolean(editingTransaction && isLinkedTransaction(editingTransaction))} required />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="transaction-description" className={cn("text-xs sm:text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Description</label>
                      <Input id="transaction-description" placeholder="e.g. Woolworths" value={transactionForm.description} onChange={(e) => setTransactionForm({ ...transactionForm, description: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="transaction-category" className={cn("text-xs sm:text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Category</label>
                      <select id="transaction-category" className={cn("flex h-10 rounded-xl border px-3 py-1 text-sm shadow-sm w-full", "glass-input")} value={transactionForm.category_id} onChange={(e) => setTransactionForm({ ...transactionForm, category_id: e.target.value })}>
                        <option value="">No category</option>
                        {categories.filter((c) => c.type === transactionForm.type).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="transaction-date" className={cn("text-xs sm:text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Date</label>
                      <Input id="transaction-date" type="date" className="h-10" value={transactionForm.date} onChange={(e) => setTransactionForm({ ...transactionForm, date: e.target.value })} required />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMoreDetails(!showMoreDetails)}
                    aria-expanded={showMoreDetails}
                    className={cn("sm:hidden flex items-center gap-1 text-sm font-medium", theme === "light" ? "text-[#3E7A5E]" : "text-[#88B39B]")}
                  >
                    <ChevronDown className={cn("h-4 w-4 transition-transform", showMoreDetails && "rotate-180")} />
                    {showMoreDetails ? "Fewer details" : "More details"}
                  </button>
                  <div className={cn("gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3", showMoreDetails ? "grid" : "hidden sm:grid")}>
                    {transactionForm.type === "expense" && (
                      <div className="space-y-2">
                        <label htmlFor="transaction-budget" className={cn("text-xs sm:text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Budget</label>
                        <select id="transaction-budget" className={cn("flex h-10 rounded-xl border px-3 py-1 text-sm shadow-sm w-full", "glass-input")} value={transactionForm.budget_id} onChange={(e) => handleTransactionBudgetChange(e.target.value)}>
                          <option value="">{transactionForm.category_id ? "Match by category" : "No budget"}</option>
                          {budgets.map((b) => <option key={b.id} value={b.id}>{b.name}{b.category && b.category.name !== b.name ? ` (${b.category.name})` : ""}</option>)}
                        </select>
                      </div>
                    )}
                    <div className="space-y-2">
                      <label htmlFor="transaction-account" className={cn("text-xs sm:text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Account</label>
                      <select id="transaction-account" className={cn("flex h-10 rounded-xl border px-3 py-1 text-sm shadow-sm w-full", "glass-input")} value={transactionForm.account_type} onChange={(e) => setTransactionForm({ ...transactionForm, account_type: e.target.value as "checking" | "savings" })} disabled={Boolean(editingTransaction && isLinkedTransaction(editingTransaction))}>
                        <option value="checking">Checking account</option>
                        <option value="savings">Savings account</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="transaction-notes" className={cn("text-xs sm:text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Notes</label>
                      <Input id="transaction-notes" placeholder="Optional notes" value={transactionForm.notes} onChange={(e) => setTransactionForm({ ...transactionForm, notes: e.target.value })} />
                    </div>
                    <div className="space-y-2 sm:col-span-2 lg:col-span-3">
                      <label className={cn("text-xs sm:text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Tags</label>
                      <TagInput value={transactionForm.tags} onChange={(tags) => setTransactionForm({ ...transactionForm, tags })} placeholder="Add tags (press Enter or comma to add)" suggestions={popularTags.map(tag => tag.tag)} />
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 justify-end">
                    <Button type="submit" className="w-full sm:w-auto">{editingTransaction ? "Save changes" : "Save transaction"}</Button>
                    <Button type="button" variant="outline" onClick={closeTransactionForm} className="w-full sm:w-auto">Cancel</Button>
                    {editingTransaction && (
                      <Button type="button" variant="ghost" className="w-full sm:w-auto text-red-500 hover:text-red-600" onClick={() => setItemToDelete({ kind: "transaction", id: editingTransaction.id, name: editingTransaction.description || "" })}>
                        <Trash2 className="h-4 w-4 mr-2" />
                        Delete
                      </Button>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Transactions list */}
          <Card className="mobile-card">
            <CardContent className="p-0">
              {transactions.length === 0 ? (
                <p className={cn("mobile-text text-center py-6 xs:py-8", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>No transactions found</p>
              ) : (
                <div className="divide-y">
                  {transactions.map((t) => {
                    const tags: string[] = t.tags ? JSON.parse(t.tags) : []
                    const addedBy = getMemberName(t.created_by_user_id)
                    return (
                      <div key={t.id} className={cn("flex items-center gap-2 transition-colors", theme === "light" ? "hover:bg-[#E6E0D6]/20" : "hover:bg-[#38352F]/20")}>
                        {/* The whole row opens the transaction for editing */}
                        <button
                          type="button"
                          onClick={() => handleEditTransaction(t)}
                          aria-label={`Edit ${t.description || "transaction"}`}
                          className="flex flex-1 min-w-0 items-center gap-3 px-4 lg:px-6 py-3 text-left"
                        >
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{t.description || "Untitled transaction"}</p>
                            <p className={cn("text-xs truncate mt-0.5", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
                              {[formatDate(t.date), t.category?.name, addedBy && `Added by ${addedBy}`].filter(Boolean).join(" · ")}
                            </p>
                            {tags.length > 0 && (
                              <div className="flex items-center gap-1 mt-1">
                                <TagIcon className={cn("h-3 w-3", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")} />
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
                        <Button variant="ghost" size="icon" aria-label={`Delete ${t.description || "transaction"}`} className={cn("hidden sm:inline-flex mr-2 lg:mr-4 flex-shrink-0", theme === "light" ? "text-[#6C7A73] hover:text-red-400" : "text-[#B5AD9F] hover:text-red-400")} onClick={() => setItemToDelete({ kind: "transaction", id: t.id, name: t.description || "" })}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    )
                  })}
                </div>
              )}
              {count > TRANSACTIONS_PAGE_SIZE && renderTransactionPaging()}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Budget detail modal (transactions and recurring items) */}
      {selectedBudget && (
        <BudgetDetailModal
          budget={budgets.find((b) => b.id === selectedBudget.id) || selectedBudget}
          onClose={() => setSelectedBudget(null)}
          onChanged={() => {
            loadBudgets()
            loadTransactions()
          }}
        />
      )}

      <ConfirmDialog
        open={itemToDelete !== null}
        onOpenChange={(open) => !open && setItemToDelete(null)}
        title={itemToDelete ? `Delete ${itemToDelete.kind}` : "Delete"}
        description={getDeleteDescription()}
        onConfirm={handleConfirmDelete}
        confirmText="Delete"
        cancelText="Cancel"
        variant="destructive"
      />
    </div>
  )
}
