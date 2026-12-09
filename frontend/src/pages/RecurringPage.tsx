import { useEffect, useState } from "react"
import ScrollIntoViewAnchor from "@/components/ScrollIntoViewAnchor"
import { Repeat, Play, CheckCircle2, Pause, Trash2, PiggyBank, Plus, Pencil, ChevronDown } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import BudgetDetailModal from "@/components/budgets/BudgetDetailModal"
import { accountsApi, budgetsApi, recurringApi, type Budget, type RecurringTransaction } from "@/lib/api"
import { formatCurrency, formatDate, cn } from "@/lib/utils"
import { useTheme } from "@/contexts/ThemeContext"

interface RecurringPageProps {
  // Called after bills change, since bills set their budget's amount
  onChanged?: () => void
}

const emptyBillForm = { description: "", amount: "", due_day: "", budget_id: "" }

// Bills are recurring expenses stored against a budget. Shown as the Bills tab
// of Budgets and bills.
export default function RecurringPage({ onChanged }: RecurringPageProps) {
  const { theme } = useTheme()
  const [showBillForm, setShowBillForm] = useState(false)
  const [billForm, setBillForm] = useState(emptyBillForm)
  // The bill being edited, or null when adding a new one
  const [editingBillID, setEditingBillID] = useState<number | null>(null)
  const [accountId, setAccountId] = useState<number | null>(null)
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [recurring, setRecurring] = useState<RecurringTransaction[]>([])
  const [loading, setLoading] = useState(true)
  const [triggeringId, setTriggeringId] = useState<number | "all" | null>(null)
  const [selectedBudget, setSelectedBudget] = useState<Budget | null>(null)
  const [recurringToDelete, setRecurringToDelete] = useState<number | null>(null)
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)
  // Budget sections opened on mobile; they start collapsed so the page is easy to scan
  const [expandedBudgetIDs, setExpandedBudgetIDs] = useState<Set<number>>(new Set())

  const isLight = theme === "light"
  const mutedText = isLight ? "text-[#6C7A73]" : "text-[#ABA9A2]"
  const strongText = isLight ? "text-[#1F2A24]" : "text-[#EDEBE6]"
  const border = "glass-divider"

  const dueItems = recurring.filter((r) => r.is_active && !r.triggered_this_period)
  // Totals count expenses only, matching how budget amounts are calculated
  const dueTotal = sumExpenses(dueItems)
  const activeTotal = sumExpenses(recurring.filter((r) => r.is_active))

  function sumExpenses(items: RecurringTransaction[]): number {
    return items.filter((r) => r.type === "expense").reduce((sum, r) => sum + parseFloat(r.amount), 0)
  }

  useEffect(() => {
    loadUserAccount()
  }, [])

  useEffect(() => {
    if (accountId) loadData()
  }, [accountId])

  async function loadUserAccount() {
    try {
      const response = await accountsApi.getMyAccount()
      if (response.data && response.data.length > 0) {
        setAccountId(response.data[0].id)
      }
    } catch (error) {
      console.error("Failed to load user account", error)
    }
  }

  // Only the first load shows the loading state, so reloading after a change
  // keeps the list on screen and the page doesn't jump back to the top
  async function loadData() {
    if (!accountId) return
    try {
      const [budRes, recRes] = await Promise.all([budgetsApi.list(accountId), recurringApi.list()])
      setBudgets(budRes.data || [])
      // Income has its own tab
      setRecurring((recRes.data || []).filter((r) => r.type === "expense"))
    } catch {
      showMessage("error", "Could not load your bills")
    } finally {
      setLoading(false)
    }
  }

  function reload() {
    loadData()
    onChanged?.()
  }

  function toggleBudgetExpanded(budgetID: number) {
    setExpandedBudgetIDs((previous) => {
      const next = new Set(previous)
      if (next.has(budgetID)) next.delete(budgetID)
      else next.add(budgetID)
      return next
    })
  }

  function openAddBill() {
    if (showBillForm && editingBillID === null) {
      closeBillForm()
      return
    }
    setEditingBillID(null)
    setBillForm(emptyBillForm)
    setShowBillForm(true)
  }

  function openEditBill(item: RecurringTransaction) {
    setEditingBillID(item.id)
    setBillForm({
      description: item.description,
      amount: item.amount,
      due_day: item.due_day ? String(item.due_day) : "",
      budget_id: item.budget_id ? String(item.budget_id) : "",
    })
    setShowBillForm(true)
  }

  function closeBillForm() {
    setShowBillForm(false)
    setEditingBillID(null)
    setBillForm(emptyBillForm)
  }

  async function handleSaveBill(e: React.FormEvent) {
    e.preventDefault()
    try {
      if (editingBillID !== null) {
        await recurringApi.update(editingBillID, {
          budget_id: Number(billForm.budget_id),
          amount: billForm.amount,
          description: billForm.description,
          // 0 clears the day it is paid
          due_day: billForm.due_day ? Number(billForm.due_day) : 0,
        })
        showMessage("success", "Bill updated. Its budget amount has been adjusted.")
      } else {
        await recurringApi.create({
          budget_id: Number(billForm.budget_id),
          amount: billForm.amount,
          type: "expense",
          description: billForm.description,
          due_day: billForm.due_day ? Number(billForm.due_day) : undefined,
        })
        showMessage("success", "Bill added. Its budget amount now includes it.")
      }
      closeBillForm()
      reload()
    } catch (error) {
      showMessage("error", error instanceof Error ? error.message : "Could not save the bill")
    }
  }

  function showMessage(type: "success" | "error", text: string) {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 3000)
  }

  async function handleTrigger(item: RecurringTransaction) {
    setTriggeringId(item.id)
    try {
      await recurringApi.trigger(item.id, { force: item.triggered_this_period })
      showMessage("success", `Captured ${item.description} for this month`)
      reload()
    } catch (error) {
      showMessage("error", error instanceof Error ? error.message : "Could not capture the bill")
    } finally {
      setTriggeringId(null)
    }
  }

  async function handleTriggerAllDue() {
    setTriggeringId("all")
    try {
      const budgetIds = Array.from(new Set(dueItems.flatMap((r) => (r.budget_id ? [r.budget_id] : []))))
      const results = await Promise.all(budgetIds.map((id) => budgetsApi.triggerRecurring(id)))
      const created = results.reduce((sum, r) => sum + (r.data?.created?.length || 0), 0)
      showMessage("success", `Captured ${created} bill${created === 1 ? "" : "s"}`)
      reload()
    } catch (error) {
      showMessage("error", error instanceof Error ? error.message : "Could not capture the bills")
    } finally {
      setTriggeringId(null)
    }
  }

  async function handleToggleActive(item: RecurringTransaction) {
    try {
      await recurringApi.update(item.id, { is_active: !item.is_active })
      reload()
    } catch {
      showMessage("error", "Could not update the bill")
    }
  }

  async function handleDeleteRecurring() {
    if (!recurringToDelete) return
    try {
      await recurringApi.delete(recurringToDelete)
      reload()
    } catch {
      showMessage("error", "Could not delete the bill")
    }
  }

  function renderBillForm() {
    return (
      <Card className={cn("border", "glass-card")}>
        <CardContent className="pt-6">
          {editingBillID !== null && <p className={cn("text-sm font-medium mb-3", strongText)}>Edit bill</p>}
          <form onSubmit={handleSaveBill} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input placeholder="e.g. Netflix" value={billForm.description} onChange={(e) => setBillForm({ ...billForm, description: e.target.value })} aria-label="Bill name" required />
            <Input type="number" step="0.01" min="0.01" placeholder="Amount" value={billForm.amount} onChange={(e) => setBillForm({ ...billForm, amount: e.target.value })} aria-label="Monthly amount" required />
            <Input type="number" min="1" max="31" placeholder="Day paid (optional)" value={billForm.due_day} onChange={(e) => setBillForm({ ...billForm, due_day: e.target.value })} aria-label="Day of the month it is paid" />
            <select className="glass-input flex h-9 w-full rounded-md border px-3 py-1 text-sm shadow-sm" value={billForm.budget_id} onChange={(e) => setBillForm({ ...billForm, budget_id: e.target.value })} aria-label="Budget" required>
              <option value="">Which budget?</option>
              {budgets.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <div className="sm:col-span-2 lg:col-span-4 flex gap-2">
              <Button type="submit" size="sm">{editingBillID !== null ? "Save changes" : "Save bill"}</Button>
              <Button type="button" variant="outline" size="sm" onClick={closeBillForm}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    )
  }

  function renderSummaryCard(title: string, value: string, subtitle: string) {
    return (
      <Card className={cn("border", "glass-card")}>
        <CardHeader className="pb-2">
          <CardTitle className={cn("text-sm font-medium", mutedText)}>{title}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className={cn("text-2xl font-bold", strongText)}>{value}</p>
          <p className={cn("text-xs mt-1", mutedText)}>{subtitle}</p>
        </CardContent>
      </Card>
    )
  }

  function renderItem(item: RecurringTransaction) {
    const isDue = item.is_active && !item.triggered_this_period
    return (
      <div key={item.id} className={cn("flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 p-3 rounded-md border", border, !item.is_active && "opacity-60")}>
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className={cn("h-8 w-8 rounded-full flex items-center justify-center flex-shrink-0 text-white", item.triggered_this_period ? "bg-[#6BAF92]" : isDue ? (isLight ? "bg-[#D9B44A]" : "bg-[#C9A24A]") : "bg-[#6C7A73]")}>
            {item.triggered_this_period ? <CheckCircle2 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
          </div>
          <div className="flex-1 min-w-0">
            <p className={cn("text-sm font-medium truncate", strongText)}>{item.description}</p>
            <p className={cn("text-xs", mutedText)}>
              {formatCurrency(item.amount)}
              {item.due_day && ` · due on day ${item.due_day}`}
              {!item.is_active && " · paused"}
              {item.triggered_this_period && item.triggered_transaction && ` · captured ${formatDate(item.triggered_transaction.date)}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {isDue && <Badge className={cn("text-xs", isLight ? "bg-[#D9B44A] text-[#1F2A24]" : "bg-[#C9A24A] text-[#1F2A24]")}>Due</Badge>}
          {item.is_active && (
            <Button size="sm" variant={item.triggered_this_period ? "outline" : "default"} disabled={triggeringId !== null} onClick={() => handleTrigger(item)}>
              <Play className="h-3.5 w-3.5 mr-1" />
              {item.triggered_this_period ? "Again" : "Capture"}
            </Button>
          )}
          <Button variant="ghost" size="icon" className={mutedText} onClick={() => openEditBill(item)} aria-label={`Edit ${item.description}`}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className={mutedText} onClick={() => handleToggleActive(item)} title={item.is_active ? "Pause" : "Resume"}>
            {item.is_active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" className={cn(mutedText, "hover:text-red-400")} onClick={() => setRecurringToDelete(item.id)}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    )
  }

  function renderBudgetGroup(budget: Budget) {
    const items = recurring.filter((r) => r.budget_id === budget.id)
    if (items.length === 0) return null
    const due = items.filter((r) => r.is_active && !r.triggered_this_period).length
    const isExpanded = expandedBudgetIDs.has(budget.id)
    return (
      <Card key={budget.id} className={cn("border", "glass-card")}>
        <CardHeader className={cn("flex flex-row items-center justify-between gap-2", isExpanded ? "pb-3" : "pb-6 sm:pb-3")}>
          {/* On mobile the header toggles the section; on larger screens it is always open */}
          <button
            type="button"
            className="flex items-center gap-2 flex-1 min-w-0 text-left sm:cursor-default"
            onClick={() => toggleBudgetExpanded(budget.id)}
            aria-expanded={isExpanded}
          >
            <ChevronDown className={cn("h-4 w-4 flex-shrink-0 transition-transform sm:hidden", mutedText, !isExpanded && "-rotate-90")} />
            <div className="min-w-0">
              <CardTitle className={cn("text-base", strongText)}>{budget.name}</CardTitle>
              <p className={cn("text-xs mt-1", mutedText)}>
                {budget.category?.name} · {formatCurrency(budget.amount)} a {budget.period === "weekly" ? "week" : budget.period === "yearly" ? "year" : "month"} · {due === 0 ? "all captured" : `${due} due`}
              </p>
            </div>
          </button>
          <Button variant="outline" size="sm" className="flex-shrink-0" onClick={() => setSelectedBudget(budget)}>
            <PiggyBank className="h-3.5 w-3.5 mr-1" />
            Manage
          </Button>
        </CardHeader>
        <CardContent className={cn("space-y-2", !isExpanded && "hidden sm:block")}>{items.map(renderItem)}</CardContent>
      </Card>
    )
  }

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2" data-tutorial="bills-page">
          <div>
            <h2 className={cn("text-lg sm:text-xl font-semibold", strongText)}>Bills</h2>
            <p className={cn("text-xs sm:text-sm", mutedText)}>Fixed payments you capture once a month. A budget's amount is the total of its bills.</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            {dueItems.length > 0 && (
              <Button disabled={triggeringId !== null} onClick={handleTriggerAllDue} size="sm" className="hover:shadow-lg transition-all duration-300">
                <Play className="h-4 w-4 mr-2" />
                Capture all due ({dueItems.length})
              </Button>
            )}
            <Button variant={dueItems.length > 0 ? "outline" : "default"} size="sm" onClick={openAddBill} disabled={budgets.length === 0}>
              <Plus className="h-4 w-4 mr-2" />
              Add a bill
            </Button>
          </div>
        </div>

        {showBillForm && <ScrollIntoViewAnchor trigger={editingBillID ?? "new"} />}
        {showBillForm && renderBillForm()}

        {message && (
          <div className={cn("p-3 rounded-lg text-sm", message.type === "success" ? "bg-[#6BAF92]/20 text-[#6BAF92]" : "bg-red-500/20 text-red-400")}>
            {message.text}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          {renderSummaryCard("Still due", formatCurrency(dueTotal), `${dueItems.length} bill${dueItems.length === 1 ? "" : "s"} not yet captured this month`)}
          {renderSummaryCard("Each month", formatCurrency(activeTotal), `${recurring.filter((r) => r.is_active).length} active bill${recurring.filter((r) => r.is_active).length === 1 ? "" : "s"}`)}
          {renderSummaryCard("Budgets", String(budgets.filter((b) => b.recurring_count > 0).length), "budgets with bills")}
        </div>

        {loading ? (
          <p className={cn("text-center py-8", mutedText)}>Loading...</p>
        ) : recurring.length === 0 ? (
          <div className="text-center py-16">
            <Repeat className={cn("h-12 w-12 mx-auto mb-4", mutedText)} />
            <h2 className={cn("text-lg font-semibold mb-1", strongText)}>No bills yet</h2>
            <p className={cn("text-sm", mutedText)}>
              {budgets.length === 0
                ? "Create a budget first on the Budgets tab, then add the bills you pay from it."
                : "Add rent, debit orders and subscriptions, then capture them each month with one click."}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">{budgets.map(renderBudgetGroup)}</div>
        )}
      </div>

      {selectedBudget && (
        <BudgetDetailModal
          budget={budgets.find((b) => b.id === selectedBudget.id) || selectedBudget}
          onClose={() => setSelectedBudget(null)}
          onChanged={reload}
        />
      )}

      <ConfirmDialog
        open={recurringToDelete !== null}
        onOpenChange={(open) => !open && setRecurringToDelete(null)}
        title="Delete bill"
        description="This removes the bill and lowers its budget. Payments already captured are kept."
        onConfirm={handleDeleteRecurring}
        confirmText="Delete"
        cancelText="Cancel"
        variant="destructive"
      />
    </>
  )
}
