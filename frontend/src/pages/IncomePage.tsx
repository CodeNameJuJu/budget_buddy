import { useEffect, useState } from "react"
import ScrollIntoViewAnchor from "@/components/ScrollIntoViewAnchor"
import { Banknote, CheckCircle2, Clock, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FlashMessage } from "@/components/ui/flash-message"
import { useFlashMessage } from "@/hooks/useFlashMessage"
import {
  accountsApi,
  categoriesApi,
  recurringApi,
  type AccountMember,
  type Category,
  type RecurringTransaction,
} from "@/lib/api"
import { formatCurrency, formatDate, cn } from "@/lib/utils"
import { useTheme } from "@/contexts/ThemeContext"

interface IncomeForm {
  description: string
  amount: string
  due_day: string
  category_id: string
  earner_user_id: string
  record_this_month: boolean
}

const emptyForm: IncomeForm = { description: "", amount: "", due_day: "", category_id: "", earner_user_id: "", record_this_month: false }

function memberName(member: AccountMember): string {
  return member.first_name || member.email
}

// Regular income such as a salary. Each one is recorded automatically as a
// transaction on its pay day every month. Shown as the Income tab of Budgets
// and bills.
export default function IncomePage() {
  const { theme } = useTheme()
  const isLight = theme === "light"
  const mutedText = isLight ? "text-[#6C7A73]" : "text-[#ABA9A2]"
  const strongText = isLight ? "text-[#1F2A24]" : "text-[#EDEBE6]"
  const { message, showMessage, showError } = useFlashMessage()

  const [accountId, setAccountId] = useState<number | null>(null)
  const [billingDay, setBillingDay] = useState(25)
  const [income, setIncome] = useState<RecurringTransaction[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [members, setMembers] = useState<AccountMember[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<IncomeForm>(emptyForm)
  const [incomeToDelete, setIncomeToDelete] = useState<RecurringTransaction | null>(null)

  useEffect(() => {
    loadAccount()
  }, [])

  useEffect(() => {
    if (accountId) loadData()
  }, [accountId])

  async function loadAccount() {
    try {
      const response = await accountsApi.getMyAccount()
      const account = response.data?.[0]
      if (account) {
        setAccountId(account.id)
        setBillingDay(account.billing_cycle_day || 25)
      }
    } catch (error) {
      showError(error, "Could not load your account")
    }
  }

  async function loadData() {
    if (!accountId) return
    setIsLoading(true)
    try {
      const [recurringResponse, categoryResponse, memberResponse] = await Promise.all([
        recurringApi.list(),
        categoriesApi.list(accountId, "income"),
        accountsApi.members(),
      ])
      setIncome((recurringResponse.data || []).filter((r) => r.type === "income"))
      setCategories(categoryResponse.data || [])
      setMembers(memberResponse.data || [])
    } catch (error) {
      showError(error, "Could not load your income")
    } finally {
      setIsLoading(false)
    }
  }

  function openAddForm() {
    setEditingId(null)
    setForm({
      ...emptyForm,
      due_day: String(billingDay),
      category_id: categories[0] ? String(categories[0].id) : "",
      earner_user_id: members[0] ? String(members[0].id) : "",
    })
    setShowForm(true)
  }

  function openEditForm(item: RecurringTransaction) {
    setEditingId(item.id)
    setForm({
      description: item.description,
      amount: item.amount,
      due_day: item.due_day ? String(item.due_day) : "",
      category_id: item.category_id ? String(item.category_id) : categories[0] ? String(categories[0].id) : "",
      earner_user_id: item.earner_user_id ? String(item.earner_user_id) : "",
      record_this_month: false,
    })
    setShowForm(true)
  }

  function closeForm() {
    setShowForm(false)
    setEditingId(null)
    setForm(emptyForm)
  }

  async function createSalaryCategory() {
    if (!accountId) return
    try {
      const response = await categoriesApi.create({ account_id: accountId, name: "Salary", type: "income", colour: "#6BAF92" })
      setCategories([...categories, response.data])
      setForm({ ...form, category_id: String(response.data.id) })
    } catch (error) {
      showError(error, "Could not create the Salary category")
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const details = {
      description: form.description.trim(),
      amount: form.amount,
      due_day: Number(form.due_day),
      category_id: Number(form.category_id),
      earner_user_id: form.earner_user_id ? Number(form.earner_user_id) : undefined,
    }
    try {
      if (editingId) {
        await recurringApi.update(editingId, details)
        showMessage("success", "Income updated")
      } else {
        await recurringApi.create({ ...details, type: "income", record_this_month: form.record_this_month })
        showMessage("success", "Income added. It is recorded automatically on its pay day each month.")
      }
      closeForm()
      loadData()
    } catch (error) {
      showError(error, "Could not save the income")
    }
  }

  async function handleToggleActive(item: RecurringTransaction) {
    try {
      await recurringApi.update(item.id, { is_active: !item.is_active })
      loadData()
    } catch (error) {
      showError(error, "Could not update the income")
    }
  }

  async function handleDelete() {
    if (!incomeToDelete) return
    try {
      await recurringApi.delete(incomeToDelete.id)
      loadData()
    } catch (error) {
      showError(error, "Could not delete the income")
    }
  }

  function getStatus(item: RecurringTransaction): { icon: typeof Clock; text: string; isReceived: boolean } {
    if (!item.is_active) return { icon: Pause, text: "Paused", isReceived: false }
    if (item.triggered_this_period && item.triggered_transaction) {
      return { icon: CheckCircle2, text: `Received ${formatDate(item.triggered_transaction.date)}`, isReceived: true }
    }
    return { icon: Clock, text: item.pay_date ? `Expected ${formatDate(item.pay_date)}` : "Expected this month", isReceived: false }
  }

  const monthlyTotal = income.filter((i) => i.is_active).reduce((sum, i) => sum + parseFloat(i.amount), 0)

  /* -------------------------------- */
  /* RENDER METHODS */
  /* -------------------------------- */

  function renderForm() {
    return (
      <Card className="glass-card border">
        <CardHeader className="pb-2">
          <CardTitle className={cn("text-base", strongText)}>{editingId ? "Edit income" : "Add regular income"}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <label htmlFor="income-description" className={cn("text-xs font-medium", mutedText)}>Name</label>
              <Input id="income-description" placeholder="e.g. Salary" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
            </div>
            <div className="space-y-1">
              <label htmlFor="income-amount" className={cn("text-xs font-medium", mutedText)}>Take-home amount</label>
              <Input id="income-amount" type="number" step="0.01" min="0.01" placeholder="0.00" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
            </div>
            <div className="space-y-1">
              <label htmlFor="income-day" className={cn("text-xs font-medium", mutedText)}>Paid on day</label>
              <Input id="income-day" type="number" min="1" max="31" value={form.due_day} onChange={(e) => setForm({ ...form, due_day: e.target.value })} required />
            </div>
            {members.length > 1 && (
              <div className="space-y-1">
                <label htmlFor="income-earner" className={cn("text-xs font-medium", mutedText)}>Whose income</label>
                <select id="income-earner" className="glass-input flex h-9 w-full rounded-md border px-3 py-1 text-sm shadow-sm" value={form.earner_user_id} onChange={(e) => setForm({ ...form, earner_user_id: e.target.value })}>
                  {members.map((m) => <option key={m.id} value={m.id}>{memberName(m)}</option>)}
                </select>
              </div>
            )}
            <div className="space-y-1">
              <label htmlFor="income-category" className={cn("text-xs font-medium", mutedText)}>Category</label>
              {categories.length > 0 ? (
                <select id="income-category" className="glass-input flex h-9 w-full rounded-md border px-3 py-1 text-sm shadow-sm" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} required>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              ) : (
                <Button type="button" variant="outline" className="w-full" onClick={createSalaryCategory}>Create a Salary category</Button>
              )}
            </div>
            {!editingId && (
              <label className={cn("sm:col-span-2 lg:col-span-3 flex items-center gap-2 text-sm", mutedText)}>
                <input type="checkbox" checked={form.record_this_month} onChange={(e) => setForm({ ...form, record_this_month: e.target.checked })} />
                Already paid this month? Add this month's payment now
              </label>
            )}
            <div className="sm:col-span-2 lg:col-span-3 flex gap-2">
              <Button type="submit" size="sm" disabled={!form.category_id}>{editingId ? "Save changes" : "Save income"}</Button>
              <Button type="button" variant="outline" size="sm" onClick={closeForm}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    )
  }

  function renderItem(item: RecurringTransaction) {
    const status = getStatus(item)
    const earner = members.find((m) => m.id === item.earner_user_id)
    return (
      <div key={item.id} className={cn("flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-md border glass-divider", !item.is_active && "opacity-60")}>
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className={cn("h-9 w-9 rounded-full flex items-center justify-center flex-shrink-0 text-white", status.isReceived ? "bg-[#6BAF92]" : "bg-[#6C7A73]")}>
            <status.icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className={cn("text-sm font-medium truncate", strongText)}>
              {item.description}
              {members.length > 1 && earner && <span className={cn("font-normal", mutedText)}> · {memberName(earner)}</span>}
            </p>
            <p className={cn("text-xs", mutedText)}>
              {formatCurrency(item.amount)} on day {item.due_day} · {status.text}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <Button variant="ghost" size="icon" className={mutedText} onClick={() => openEditForm(item)} aria-label={`Edit ${item.description}`}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className={mutedText} onClick={() => handleToggleActive(item)} aria-label={item.is_active ? `Pause ${item.description}` : `Resume ${item.description}`}>
            {item.is_active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" className={cn(mutedText, "hover:text-red-400")} onClick={() => setIncomeToDelete(item)} aria-label={`Delete ${item.description}`}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    )
  }

  function renderList() {
    if (isLoading) return <p className={cn("text-center py-8", mutedText)}>Loading...</p>
    if (income.length === 0) {
      return (
        <div className="text-center py-16">
          <Banknote className={cn("h-12 w-12 mx-auto mb-4", mutedText)} />
          <h2 className={cn("text-lg font-semibold mb-1", strongText)}>No regular income yet</h2>
          <p className={cn("text-sm", mutedText)}>Add your salary - and your partner's - once, and it is recorded for you every payday.</p>
        </div>
      )
    }
    return <div className="space-y-2">{income.map(renderItem)}</div>
  }

  function render() {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2" data-tutorial="income-page">
          <div>
            <h2 className={cn("text-lg sm:text-xl font-semibold", strongText)}>Income</h2>
            <p className={cn("text-xs sm:text-sm", mutedText)}>
              Regular income is recorded automatically on its pay day.
              {income.length > 0 && ` ${formatCurrency(monthlyTotal)} a month.`}
            </p>
          </div>
          <Button size="sm" onClick={openAddForm}>
            <Plus className="h-4 w-4 mr-2" />
            Add income
          </Button>
        </div>
        <FlashMessage message={message} />
        {showForm && <ScrollIntoViewAnchor trigger={editingId ?? "new"} />}
        {showForm && renderForm()}
        {renderList()}
        <ConfirmDialog
          open={incomeToDelete !== null}
          onOpenChange={(open) => !open && setIncomeToDelete(null)}
          title="Delete income"
          description="It will no longer be recorded each month. Payments already recorded are kept."
          onConfirm={handleDelete}
          confirmText="Delete"
          cancelText="Cancel"
          variant="destructive"
        />
      </div>
    )
  }

  return render()
}
