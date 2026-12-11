import { useEffect, useRef, useState } from "react"
import ScrollIntoViewAnchor from "@/components/ScrollIntoViewAnchor"
import { Plus, Trash2, Edit2, PiggyBank, Target, Sparkles, Repeat } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FlashMessage } from "@/components/ui/flash-message"
import BudgetDetailModal from "@/components/budgets/BudgetDetailModal"
import { useFlashMessage } from "@/hooks/useFlashMessage"
import { budgetsApi, categoriesApi, type Budget, type Category } from "@/lib/api"
import { useAccount } from "@/contexts/AccountContext"
import { useTheme } from "@/contexts/ThemeContext"
import { useTransactionSheet } from "@/contexts/TransactionSheetContext"
import { cn, formatCurrency, haptic, todayLocal, toneStyle } from "@/lib/utils"

// The Budgets tab of Budgets and bills: spending limits and how each is going
export default function BudgetsTab() {
  const { theme } = useTheme()
  const { accountId } = useAccount()
  const { version } = useTransactionSheet()
  const { message, showMessage } = useFlashMessage()
  const [categories, setCategories] = useState<Category[]>([])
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
  // Nothing is removed until the user confirms in the dialog
  const [budgetToDelete, setBudgetToDelete] = useState<Budget | null>(null)

  useEffect(() => {
    if (!accountId) return
    loadBudgets()
    categoriesApi.list(accountId).then((response) => setCategories(response.data || [])).catch(() => setCategories([]))
  }, [accountId])

  // A transaction added from the add button changes what is spent
  const firstVersion = useRef(version)
  useEffect(() => {
    if (version !== firstVersion.current) loadBudgets()
  }, [version])

  function getErrorMessage(error: unknown, fallback: string): string {
    return error instanceof Error && error.message ? error.message : fallback
  }

  async function loadBudgets() {
    if (!accountId) return
    try {
      const response = await budgetsApi.list(accountId)
      setBudgets(response.data || [])
    } catch {
      showMessage("error", "Could not load your budgets")
    }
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

    haptic()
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

  const expenseCategories = categories.filter((c) => c.type === "expense")

  return (
    <>
      <FlashMessage message={message} />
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
                      <Button variant="ghost" size="icon" className={cn(theme === "light" ? "text-[#6C7A73] hover:text-red-400" : "text-[#B5AD9F] hover:text-red-400", "-mt-1")} onClick={() => setBudgetToDelete(budget)}>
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

      {/* Budget detail modal (transactions and recurring items) */}
      {selectedBudget && (
        <BudgetDetailModal
          budget={budgets.find((b) => b.id === selectedBudget.id) || selectedBudget}
          onClose={() => setSelectedBudget(null)}
          onChanged={loadBudgets}
        />
      )}

      <ConfirmDialog
        open={budgetToDelete !== null}
        onOpenChange={(open) => !open && setBudgetToDelete(null)}
        title="Delete budget"
        description={`Are you sure you want to delete "${budgetToDelete?.name}"? Its bills will be removed too. Transactions already captured are kept.`}
        onConfirm={() => budgetToDelete && handleDeleteBudget(budgetToDelete.id)}
        confirmText="Delete"
        cancelText="Cancel"
        variant="destructive"
      />
    </>
  )
}
