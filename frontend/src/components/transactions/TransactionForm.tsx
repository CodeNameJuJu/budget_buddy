import { useMemo, useState } from "react"
import { ChevronDown, Copy, History, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import TagInput from "@/components/ui/tag-input"
import { matchCategoryRule } from "@/lib/categoryRules"
import { cn, formatCurrency, todayLocal } from "@/lib/utils"
import { useTheme } from "@/contexts/ThemeContext"
import type { Budget, Category, CategoryRule, PopularTag, Transaction } from "@/lib/api"

export interface TransactionFormValues {
  amount: string
  type: "income" | "expense"
  description: string
  date: string
  category_id: string
  budget_id: string
  notes: string
  tags: string[]
  account_type: "checking" | "savings"
}

export const EMPTY_TRANSACTION: TransactionFormValues = {
  amount: "",
  type: "expense",
  description: "",
  date: "",
  category_id: "",
  budget_id: "",
  notes: "",
  tags: [],
  account_type: "checking",
}

export function isLinkedTransaction(t: Transaction): boolean {
  return Boolean(t.savings_allocation_id || t.credit_payment_id)
}

export function valuesFromTransaction(t: Transaction): TransactionFormValues {
  return {
    amount: String(t.amount),
    type: t.type,
    description: t.description || "",
    date: t.date.slice(0, 10),
    category_id: t.category_id ? String(t.category_id) : "",
    budget_id: t.budget_id ? String(t.budget_id) : "",
    notes: t.notes || "",
    tags: t.tags ? JSON.parse(t.tags) : [],
    account_type: t.account_type || "checking",
  }
}

// What the form tells the page about how the category was chosen
export interface TransactionFormMeta {
  // A category was suggested (by a rule or from last time) and the user chose a different one
  correctedSuggestion: boolean
}

const MAX_DESCRIPTION_SUGGESTIONS = 5
const QUICK_PICK_COUNT = 4

interface TransactionFormProps {
  // The transaction being edited, or null for a new one
  editing: Transaction | null
  initialValues: TransactionFormValues
  categories: Category[]
  budgets: Budget[]
  popularTags: PopularTag[]
  rules: CategoryRule[]
  // Recent transactions, newest first, for suggestions and quick picks
  recent: Transaction[]
  saving: boolean
  onSubmit: (values: TransactionFormValues, meta: TransactionFormMeta) => void
  onCancel: () => void
  onDelete?: () => void
  // Starts a new transaction with the same details, dated today
  onAddAgain?: (values: TransactionFormValues) => void
}

export default function TransactionForm({
  editing,
  initialValues,
  categories,
  budgets,
  popularTags,
  rules,
  recent,
  saving,
  onSubmit,
  onCancel,
  onDelete,
  onAddAgain,
}: TransactionFormProps) {
  const { theme } = useTheme()
  const mutedText = theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"
  const linkText = theme === "light" ? "text-[#3E7A5E]" : "text-[#88B39B]"
  const labelClass = cn("text-xs sm:text-sm font-medium", mutedText)
  const selectClass = cn("flex h-10 rounded-xl border px-3 py-1 text-sm shadow-sm w-full", "glass-input")

  const [form, setForm] = useState<TransactionFormValues>({ ...initialValues, date: initialValues.date || todayLocal() })
  const isLinked = Boolean(editing && isLinkedTransaction(editing))
  // Budget, account, notes and tags are folded away on phones to keep the form short
  const [showMoreDetails, setShowMoreDetails] = useState(
    Boolean(form.budget_id || form.notes || form.tags.length > 0 || form.account_type === "savings")
  )
  // Once a category is picked by hand, typing the description no longer changes it
  const [categoryChosen, setCategoryChosen] = useState(Boolean(editing || initialValues.category_id))
  const [categorySuggestedBy, setCategorySuggestedBy] = useState<"rule" | "history" | null>(null)
  // The last category suggested, to notice when the user corrects it
  const [lastSuggestion, setLastSuggestion] = useState<string | null>(null)
  const [descriptionFocused, setDescriptionFocused] = useState(false)

  // The latest transaction for each description, so picking one repeats it
  const pastTransactions = useMemo(() => {
    const seen = new Set<string>()
    return recent.filter((t) => {
      const key = t.description?.trim().toLowerCase()
      if (!key || seen.has(key) || isLinkedTransaction(t)) return false
      seen.add(key)
      return true
    })
  }, [recent])

  const descriptionSuggestions = useMemo(() => {
    const text = form.description.trim().toLowerCase()
    if (!text || editing) return []
    return pastTransactions
      .filter((t) => {
        const description = t.description!.toLowerCase()
        return description.includes(text) && description !== text
      })
      .slice(0, MAX_DESCRIPTION_SUGGESTIONS)
  }, [form.description, pastTransactions, editing])

  // The categories used most often lately, as one-tap choices
  const quickPicks = useMemo(() => {
    const counts = new Map<number, number>()
    for (const t of recent) {
      if (t.type === form.type && t.category_id && !isLinkedTransaction(t)) counts.set(t.category_id, (counts.get(t.category_id) || 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => categories.find((c) => c.id === id))
      .filter((c): c is Category => Boolean(c))
      .slice(0, QUICK_PICK_COUNT)
  }, [recent, categories, form.type])

  const typeCategories = categories.filter((c) => c.type === form.type)

  function suggestCategory(description: string, type: "income" | "expense"): { id: string; by: "rule" | "history" } | null {
    const ruleMatch = matchCategoryRule(rules, description, type)
    if (ruleMatch) return { id: String(ruleMatch), by: "rule" }
    const text = description.trim().toLowerCase()
    const past = text && pastTransactions.find((t) => t.type === type && t.category_id && t.description!.trim().toLowerCase() === text)
    return past ? { id: String(past.category_id), by: "history" } : null
  }

  function handleDescriptionChange(description: string) {
    const next = { ...form, description }
    if (!categoryChosen) {
      const suggestion = suggestCategory(description, form.type)
      next.category_id = suggestion?.id || ""
      setCategorySuggestedBy(suggestion?.by || null)
      setLastSuggestion(suggestion?.id || null)
    }
    setForm(next)
  }

  function handlePickPast(t: Transaction) {
    const budgetExists = t.budget_id && budgets.some((b) => b.id === t.budget_id)
    setForm({
      ...form,
      description: t.description || "",
      type: t.type,
      amount: form.amount || String(t.amount),
      category_id: t.category_id ? String(t.category_id) : "",
      budget_id: t.type === "expense" && budgetExists ? String(t.budget_id) : "",
    })
    setCategoryChosen(true)
    setCategorySuggestedBy(t.category_id ? "history" : null)
    setLastSuggestion(t.category_id ? String(t.category_id) : null)
    setDescriptionFocused(false)
  }

  function handleCategoryChange(categoryId: string) {
    setForm({ ...form, category_id: categoryId })
    setCategoryChosen(true)
    setCategorySuggestedBy(null)
  }

  function handleTypeChange(type: "income" | "expense") {
    // Categories belong to one type, so switching starts the choice again
    const suggestion = suggestCategory(form.description, type)
    setForm({ ...form, type, category_id: suggestion?.id || "", budget_id: "" })
    setCategorySuggestedBy(suggestion?.by || null)
    setLastSuggestion(suggestion?.id || null)
    setCategoryChosen(false)
  }

  function handleBudgetChange(budgetId: string) {
    const budget = budgets.find((b) => String(b.id) === budgetId)
    // Picking a budget fills in its category when none is chosen yet so the
    // transaction is categorised consistently
    setForm({ ...form, budget_id: budgetId, category_id: form.category_id || (budget ? String(budget.category_id) : "") })
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    onSubmit(form, { correctedSuggestion: Boolean(lastSuggestion && form.category_id && form.category_id !== lastSuggestion) })
  }

  // The budget this expense counts towards, and what it leaves in it
  const budgetImpact = useMemo(() => {
    if (form.type !== "expense") return null
    const budget = form.budget_id
      ? budgets.find((b) => String(b.id) === form.budget_id)
      : form.category_id ? budgets.find((b) => String(b.category_id) === form.category_id) : undefined
    if (!budget) return null
    // Only for a date inside the budget's current period, which its figures cover
    const date = form.date
    if ((budget.period_start && date < budget.period_start.slice(0, 10)) || (budget.period_end && date > budget.period_end.slice(0, 10))) return null
    let left = budget.remaining !== undefined ? parseFloat(budget.remaining) : parseFloat(budget.amount) - parseFloat(budget.spent || "0")
    // An edited transaction is already counted in the budget
    const alreadyCounted = editing && editing.type === "expense" && (editing.budget_id === budget.id || (!editing.budget_id && editing.category_id === budget.category_id))
    if (alreadyCounted) left += parseFloat(editing!.amount)
    const amount = parseFloat(form.amount)
    return { name: budget.name, left, after: isNaN(amount) ? null : left - amount }
  }, [form.type, form.budget_id, form.category_id, form.date, form.amount, budgets, editing])

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {isLinked && (
        <p className={cn("text-xs sm:text-sm font-medium", mutedText)}>This records a savings or credit movement, so its amount can only change from the Savings and credit page.</p>
      )}
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Type">
        {(["expense", "income"] as const).map((type) => (
          <Button
            key={type}
            type="button"
            variant={form.type === type ? "default" : "outline"}
            aria-pressed={form.type === type}
            disabled={isLinked}
            onClick={() => handleTypeChange(type)}
          >
            {type === "expense" ? "Expense" : "Income"}
          </Button>
        ))}
      </div>
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="transaction-amount" className={labelClass}>Amount</label>
          <Input id="transaction-amount" type="number" inputMode="decimal" step="0.01" min="0.01" placeholder="0.00" className="h-11 text-lg font-semibold" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} disabled={isLinked} required autoFocus={!editing} />
        </div>
        <div className="space-y-2">
          <label htmlFor="transaction-description" className={labelClass}>Description</label>
          <Input
            id="transaction-description"
            placeholder="e.g. Woolworths"
            autoComplete="off"
            value={form.description}
            onChange={(e) => handleDescriptionChange(e.target.value)}
            onFocus={() => setDescriptionFocused(true)}
            // Leave time for a tap on a suggestion to land before hiding them
            onBlur={() => setTimeout(() => setDescriptionFocused(false), 150)}
          />
          {descriptionFocused && descriptionSuggestions.length > 0 && (
            <ul className="rounded-xl border glass-card divide-y glass-divider overflow-hidden" aria-label="Used before">
              {descriptionSuggestions.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handlePickPast(t)}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-white/10"
                  >
                    <History className={cn("h-3.5 w-3.5 flex-shrink-0", mutedText)} />
                    <span className="flex-1 min-w-0 truncate">{t.description}</span>
                    <span className={cn("text-xs whitespace-nowrap", mutedText)}>
                      {[t.category?.name, formatCurrency(t.amount)].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="space-y-2">
          <label htmlFor="transaction-category" className={labelClass}>Category</label>
          {quickPicks.length > 0 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Most used categories">
              {quickPicks.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={form.category_id === String(c.id)}
                  onClick={() => handleCategoryChange(form.category_id === String(c.id) ? "" : String(c.id))}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    form.category_id === String(c.id)
                      ? "bg-[#6BAF92] border-[#6BAF92] text-white"
                      : cn("glass-input", mutedText)
                  )}
                >
                  {c.icon ? `${c.icon} ` : ""}{c.name}
                </button>
              ))}
            </div>
          )}
          <select id="transaction-category" className={selectClass} value={form.category_id} onChange={(e) => handleCategoryChange(e.target.value)}>
            <option value="">No category</option>
            {typeCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {categorySuggestedBy && form.category_id && (
            <p className={cn("text-xs", mutedText)}>
              {categorySuggestedBy === "rule" ? "Picked by your category rules" : "Picked from last time"}
            </p>
          )}
          {budgetImpact && (
            <p className={cn("text-xs font-medium", budgetImpact.after !== null && budgetImpact.after < 0 ? "text-red-500 dark:text-red-400" : linkText)} aria-live="polite">
              {budgetImpact.after === null
                ? `${formatCurrency(budgetImpact.left)} left in ${budgetImpact.name}`
                : budgetImpact.after < 0
                  ? `This takes ${budgetImpact.name} ${formatCurrency(-budgetImpact.after)} over`
                  : `${formatCurrency(budgetImpact.after)} left in ${budgetImpact.name} after this`}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <label htmlFor="transaction-date" className={labelClass}>Date</label>
          <Input id="transaction-date" type="date" className="h-10" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
        </div>
      </div>
      <button
        type="button"
        onClick={() => setShowMoreDetails(!showMoreDetails)}
        aria-expanded={showMoreDetails}
        className={cn("flex items-center gap-1 text-sm font-medium", linkText)}
      >
        <ChevronDown className={cn("h-4 w-4 transition-transform", showMoreDetails && "rotate-180")} />
        {showMoreDetails ? "Fewer details" : "More details"}
      </button>
      {showMoreDetails && (
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
          {form.type === "expense" && (
            <div className="space-y-2">
              <label htmlFor="transaction-budget" className={labelClass}>Budget</label>
              <select id="transaction-budget" className={selectClass} value={form.budget_id} onChange={(e) => handleBudgetChange(e.target.value)}>
                <option value="">{form.category_id ? "Match by category" : "No budget"}</option>
                {budgets.map((b) => <option key={b.id} value={b.id}>{b.name}{b.category && b.category.name !== b.name ? ` (${b.category.name})` : ""}</option>)}
              </select>
            </div>
          )}
          <div className="space-y-2">
            <label htmlFor="transaction-account" className={labelClass}>Account</label>
            <select id="transaction-account" className={selectClass} value={form.account_type} onChange={(e) => setForm({ ...form, account_type: e.target.value as "checking" | "savings" })} disabled={isLinked}>
              <option value="checking">Checking account</option>
              <option value="savings">Savings account</option>
            </select>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <label htmlFor="transaction-notes" className={labelClass}>Notes</label>
            <Input id="transaction-notes" placeholder="Optional notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <label className={labelClass}>Tags</label>
            <TagInput value={form.tags} onChange={(tags) => setForm({ ...form, tags })} placeholder="Add tags (press Enter or comma to add)" suggestions={popularTags.map((tag) => tag.tag)} />
          </div>
        </div>
      )}
      <div className="flex flex-col sm:flex-row-reverse gap-2">
        <Button type="submit" disabled={saving} className="w-full sm:w-auto">{saving ? "Saving..." : editing ? "Save changes" : "Save transaction"}</Button>
        <Button type="button" variant="outline" onClick={onCancel} className="w-full sm:w-auto">Cancel</Button>
        {editing && !isLinked && onAddAgain && (
          <Button type="button" variant="ghost" className="w-full sm:w-auto sm:mr-auto" onClick={() => onAddAgain(form)}>
            <Copy className="h-4 w-4 mr-2" />
            Add again
          </Button>
        )}
        {editing && onDelete && (
          <Button type="button" variant="ghost" className={cn("w-full sm:w-auto text-red-500 hover:text-red-600", !(onAddAgain && !isLinked) && "sm:mr-auto")} onClick={onDelete}>
            <Trash2 className="h-4 w-4 mr-2" />
            Delete
          </Button>
        )}
      </div>
    </form>
  )
}
