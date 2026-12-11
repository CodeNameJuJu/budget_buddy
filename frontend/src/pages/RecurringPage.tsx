import { useEffect, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"
import ScrollIntoViewAnchor from "@/components/ScrollIntoViewAnchor"
import { Repeat, Play, CheckCircle2, Pause, Trash2, PiggyBank, Plus, Pencil, ChevronDown } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FlashMessage } from "@/components/ui/flash-message"
import BudgetDetailModal from "@/components/budgets/BudgetDetailModal"
import { useFlashMessage } from "@/hooks/useFlashMessage"
import { budgetsApi, recurringApi, transactionsApi, type Budget, type RecurringTransaction } from "@/lib/api"
import { useAccount } from "@/contexts/AccountContext"
import { formatCurrency, formatDate, cn, todayLocal, toneStyle } from "@/lib/utils"
import { useTheme } from "@/contexts/ThemeContext"

interface RecurringPageProps {
  // Called after bills change, since bills set their budget's amount
  onChanged?: () => void
}

const emptyBillForm = { description: "", amount: "", due_day: "", budget_id: "", notes: "" }

// Bills are recurring expenses stored against a budget. Shown as the Bills tab
// of Budgets and bills.
export default function RecurringPage({ onChanged }: RecurringPageProps) {
  const { theme } = useTheme()
  const [showBillForm, setShowBillForm] = useState(false)
  const [billForm, setBillForm] = useState(emptyBillForm)
  // The bill being edited, or null when adding a new one
  const [editingBillID, setEditingBillID] = useState<number | null>(null)
  const { accountId } = useAccount()
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [recurring, setRecurring] = useState<RecurringTransaction[]>([])
  const [loading, setLoading] = useState(true)
  const [triggeringId, setTriggeringId] = useState<number | "all" | null>(null)
  // The bill whose capture panel is open, and the amount to capture it at
  const [captureBillID, setCaptureBillID] = useState<number | null>(null)
  const [captureAmount, setCaptureAmount] = useState("")
  const [selectedBudget, setSelectedBudget] = useState<Budget | null>(null)
  const [recurringToDelete, setRecurringToDelete] = useState<number | null>(null)
  const { message, showMessage, showError, clearMessage } = useFlashMessage()
  // Budget sections opened on mobile; they start collapsed so the page is easy to scan
  const [expandedBudgetIDs, setExpandedBudgetIDs] = useState<Set<number>>(new Set())

  const isLight = theme === "light"
  const mutedText = isLight ? "text-[#6C7A73]" : "text-[#B5AD9F]"
  const strongText = isLight ? "text-[#1F2A24]" : "text-[#EDEBE6]"
  const border = "glass-divider"
  // YYYY-MM-DD, to compare with a bill's pay date
  const today = todayLocal()

  const dueItems = recurring.filter((r) => r.is_active && !r.triggered_this_period)
  // Totals count expenses only, matching how budget amounts are calculated
  const dueTotal = sumExpenses(dueItems)
  const activeTotal = sumExpenses(recurring.filter((r) => r.is_active))
  const budgetsWithBills = budgets.filter((b) => recurring.some((r) => r.budget_id === b.id))
  const isEverySectionExpanded = budgetsWithBills.length > 0 && budgetsWithBills.every((b) => expandedBudgetIDs.has(b.id))

  function sumExpenses(items: RecurringTransaction[]): number {
    return items.filter((r) => r.type === "expense").reduce((sum, r) => sum + parseFloat(r.amount), 0)
  }

  function isOverdue(item: RecurringTransaction): boolean {
    return item.is_active && !item.triggered_this_period && Boolean(item.pay_date) && item.pay_date!.slice(0, 10) < today
  }

  // Active bills in the order they are paid this cycle, bills without a day
  // paid after those, and paused bills last
  function compareBills(a: RecurringTransaction, b: RecurringTransaction): number {
    if (a.is_active !== b.is_active) return a.is_active ? -1 : 1
    const aDate = a.pay_date?.slice(0, 10) ?? "9999"
    const bDate = b.pay_date?.slice(0, 10) ?? "9999"
    return aDate === bDate ? a.description.localeCompare(b.description) : aDate.localeCompare(bDate)
  }

  useEffect(() => {
    if (accountId) loadData()
  }, [accountId])

  // "Mark paid" on a bill reminder notification opens ?capture=<bill id>
  const [searchParams, setSearchParams] = useSearchParams()
  const captureParam = searchParams.get("capture")
  const handledCapture = useRef<string | null>(null)
  useEffect(() => {
    if (!captureParam || loading || handledCapture.current === captureParam) return
    handledCapture.current = captureParam
    setSearchParams({ tab: "bills" }, { replace: true })
    const item = recurring.find((r) => String(r.id) === captureParam)
    if (!item) {
      showMessage("error", "That bill no longer exists")
    } else if (item.triggered_this_period) {
      showMessage("success", `${item.description} is already captured this month`)
    } else {
      captureFromNotification(item)
    }
  }, [captureParam, loading])

  async function captureFromNotification(item: RecurringTransaction) {
    setTriggeringId(item.id)
    try {
      const result = await recurringApi.trigger(item.id, {})
      showCaptured(`Captured ${item.description} for ${formatCurrency(item.amount)}`, (result.data?.created || []).map((t) => t.id))
      reload()
    } catch (error) {
      showError(error, "Could not capture the bill")
    } finally {
      setTriggeringId(null)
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

  function toggleEverySection() {
    setExpandedBudgetIDs(isEverySectionExpanded ? new Set() : new Set(budgetsWithBills.map((b) => b.id)))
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
      notes: item.notes || "",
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
    const notes = billForm.notes.trim()
    try {
      if (editingBillID !== null) {
        await recurringApi.update(editingBillID, {
          budget_id: Number(billForm.budget_id),
          amount: billForm.amount,
          description: billForm.description,
          // 0 clears the day it is paid
          due_day: billForm.due_day ? Number(billForm.due_day) : 0,
          notes,
        })
        showMessage("success", "Bill updated. Its budget amount has been adjusted.")
      } else {
        await recurringApi.create({
          budget_id: Number(billForm.budget_id),
          amount: billForm.amount,
          type: "expense",
          description: billForm.description,
          due_day: billForm.due_day ? Number(billForm.due_day) : undefined,
          notes: notes || undefined,
        })
        showMessage("success", "Bill added. Its budget amount now includes it.")
      }
      closeBillForm()
      reload()
    } catch (error) {
      showError(error, "Could not save the bill")
    }
  }

  function openCapture(item: RecurringTransaction) {
    if (captureBillID === item.id) {
      closeCapture()
      return
    }
    setCaptureBillID(item.id)
    setCaptureAmount(item.amount)
  }

  function closeCapture() {
    setCaptureBillID(null)
    setCaptureAmount("")
  }

  // Captured transactions are removed again, which marks their bills as due
  async function undoCapture(transactionIDs: number[]) {
    clearMessage()
    try {
      await Promise.all(transactionIDs.map((id) => transactionsApi.delete(id)))
      showMessage("success", "Capture undone")
      reload()
    } catch (error) {
      showError(error, "Could not undo the capture")
    }
  }

  function showCaptured(text: string, transactionIDs: number[]) {
    showMessage("success", text, transactionIDs.length > 0 ? { label: "Undo", onClick: () => undoCapture(transactionIDs) } : undefined)
  }

  async function handleCapture(e: React.FormEvent, item: RecurringTransaction) {
    e.preventDefault()
    setTriggeringId(item.id)
    try {
      const isDifferentAmount = parseFloat(captureAmount) !== parseFloat(item.amount)
      const result = await recurringApi.trigger(item.id, {
        force: item.triggered_this_period,
        amount: isDifferentAmount ? captureAmount : undefined,
      })
      const created = result.data?.created || []
      showCaptured(`Captured ${item.description} for ${formatCurrency(captureAmount)}`, created.map((t) => t.id))
      closeCapture()
      reload()
    } catch (error) {
      showError(error, "Could not capture the bill")
    } finally {
      setTriggeringId(null)
    }
  }

  async function handleTriggerAllDue() {
    setTriggeringId("all")
    try {
      const budgetIds = Array.from(new Set(dueItems.flatMap((r) => (r.budget_id ? [r.budget_id] : []))))
      const results = await Promise.all(budgetIds.map((id) => budgetsApi.triggerRecurring(id)))
      const created = results.flatMap((r) => r.data?.created || [])
      showCaptured(`Captured ${created.length} bill${created.length === 1 ? "" : "s"}`, created.map((t) => t.id))
      reload()
    } catch (error) {
      showError(error, "Could not capture the bills")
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
            <Input className="sm:col-span-2 lg:col-span-4" placeholder="Notes (optional), e.g. account number or reference" value={billForm.notes} onChange={(e) => setBillForm({ ...billForm, notes: e.target.value })} aria-label="Notes" maxLength={500} />
            <div className="sm:col-span-2 lg:col-span-4 flex gap-2">
              <Button type="submit" size="sm">{editingBillID !== null ? "Save changes" : "Save bill"}</Button>
              <Button type="button" variant="outline" size="sm" onClick={closeBillForm}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    )
  }

  function renderSummaryCard(title: string, value: string, subtitle: string, tone: string, className?: string) {
    return (
      <Card className={cn("border", "glass-card tone-edge", tone, className)}>
        <CardHeader className="p-4 pb-1 sm:p-6 sm:pb-2">
          <CardTitle className={cn("text-sm font-medium", mutedText)}>{title}</CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
          <p className={cn("text-lg sm:text-2xl font-bold", strongText)}>{value}</p>
          <p className={cn("text-xs mt-1", mutedText)}>{subtitle}</p>
        </CardContent>
      </Card>
    )
  }

  // Confirms the capture, lets a bill that varies be captured at this month's
  // amount, and warns before capturing an already captured bill again
  function renderCapturePanel(item: RecurringTransaction) {
    return (
      <form onSubmit={(e) => handleCapture(e, item)} className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 mt-1 border-t glass-divider">
        <p className={cn("text-xs flex-1", item.triggered_this_period ? (isLight ? "text-[#9A7A1E]" : "text-[#C9A24A]") : mutedText)}>
          {item.triggered_this_period
            ? `Already captured${item.triggered_transaction ? ` on ${formatDate(item.triggered_transaction.date)}` : ""}. Capture it again?`
            : "Change the amount if this month's bill is different."}
        </p>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            step="0.01"
            min="0.01"
            className="h-8 w-28"
            value={captureAmount}
            onChange={(e) => setCaptureAmount(e.target.value)}
            aria-label={`Amount to capture for ${item.description}`}
            required
            autoFocus
          />
          <Button type="submit" size="sm" disabled={triggeringId !== null}>
            {item.triggered_this_period ? "Capture again" : "Capture"}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={closeCapture}>Cancel</Button>
        </div>
      </form>
    )
  }

  function renderDueText(item: RecurringTransaction) {
    if (item.pay_date) return ` · ${isOverdue(item) ? "was due" : "due"} ${formatDate(item.pay_date)}`
    return item.due_day ? ` · due on day ${item.due_day}` : ""
  }

  function renderItem(item: RecurringTransaction) {
    const isDue = item.is_active && !item.triggered_this_period
    const isItemOverdue = isOverdue(item)
    const overdueColour = isLight ? "bg-[#C8553D]" : "bg-[#D06A52]"
    const dueColour = isLight ? "bg-[#D9B44A]" : "bg-[#C9A24A]"
    return (
      <div key={item.id} className={cn("p-3 rounded-md border", border, !item.is_active && "opacity-60")}>
        {/* Always stacked: bill cards sit two to a row on wide screens, too narrow for a side-by-side row */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className={cn("h-8 w-8 rounded-full flex items-center justify-center flex-shrink-0 text-white", item.triggered_this_period ? "bg-[#6BAF92]" : isItemOverdue ? overdueColour : isDue ? dueColour : "bg-[#6C7A73]")}>
              {item.triggered_this_period ? <CheckCircle2 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className={cn("text-sm font-medium truncate", strongText)}>{item.description}</p>
              <p className={cn("text-xs", mutedText)}>
                {formatCurrency(item.amount)}
                {!item.triggered_this_period && renderDueText(item)}
                {!item.is_active && " · paused"}
                {item.triggered_this_period && item.triggered_transaction && ` · captured ${formatDate(item.triggered_transaction.date)} for ${formatCurrency(item.triggered_transaction.amount)}`}
              </p>
              {item.notes && <p className={cn("text-xs truncate", mutedText)}>{item.notes}</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {isItemOverdue && <Badge variant="destructive" className="text-xs">Overdue</Badge>}
            {isDue && !isItemOverdue && <Badge className={cn("text-xs bg-none text-[#1F2A24]", dueColour)}>Due</Badge>}
            {item.is_active && (
              <Button size="sm" variant={item.triggered_this_period ? "outline" : "default"} disabled={triggeringId !== null} onClick={() => openCapture(item)} aria-expanded={captureBillID === item.id}>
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
        {captureBillID === item.id && item.is_active && renderCapturePanel(item)}
      </div>
    )
  }

  function renderBudgetGroup(budget: Budget) {
    const items = recurring.filter((r) => r.budget_id === budget.id).sort(compareBills)
    if (items.length === 0) return null
    const due = items.filter((r) => r.is_active && !r.triggered_this_period).length
    const overdue = items.filter(isOverdue).length
    const isExpanded = expandedBudgetIDs.has(budget.id)
    return (
      <Card key={budget.id} style={toneStyle(budget.category?.colour)} className={cn("border", "glass-card tone-wash")}>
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
                {budget.category?.name && budget.category.name !== budget.name && `${budget.category.name} · `}{formatCurrency(budget.amount)} a {budget.period === "weekly" ? "week" : budget.period === "yearly" ? "year" : "month"} · {due === 0 ? "all captured" : `${due} due`}
                {overdue > 0 && <span className={isLight ? "text-[#C8553D]" : "text-[#D06A52]"}>{` · ${overdue} overdue`}</span>}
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

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          {renderSummaryCard("Still due", formatCurrency(dueTotal), `${dueItems.length} bill${dueItems.length === 1 ? "" : "s"} not yet captured this month`, "tone-terracotta", "col-span-2 sm:col-span-1")}
          {renderSummaryCard("Each month", formatCurrency(activeTotal), `${recurring.filter((r) => r.is_active).length} active bill${recurring.filter((r) => r.is_active).length === 1 ? "" : "s"}`, "tone-gold")}
          {renderSummaryCard("Budgets", String(budgets.filter((b) => b.recurring_count > 0).length), "budgets with bills", "tone-green")}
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
          <div className="space-y-3">
            {budgetsWithBills.length > 1 && (
              <div className="flex justify-end sm:hidden">
                <Button variant="ghost" size="sm" className={mutedText} onClick={toggleEverySection}>
                  {isEverySectionExpanded ? "Collapse all" : "Expand all"}
                </Button>
              </div>
            )}
            <div className="grid gap-4 lg:grid-cols-2">{budgets.map(renderBudgetGroup)}</div>
          </div>
        )}
      </div>

      <FlashMessage message={message} floating />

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
