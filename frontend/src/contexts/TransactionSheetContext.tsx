import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { CloudOff } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FlashMessage } from "@/components/ui/flash-message"
import TransactionForm, {
  EMPTY_TRANSACTION,
  isLinkedTransaction,
  valuesFromTransaction,
  type TransactionFormMeta,
  type TransactionFormValues,
} from "@/components/transactions/TransactionForm"
import { findMatchingRule, suggestRulePattern } from "@/lib/categoryRules"
import type { FlashMessageAction } from "@/hooks/useFlashMessage"
import { useFlashMessage } from "@/hooks/useFlashMessage"
import { useAccount } from "@/contexts/AccountContext"
import {
  NetworkError,
  budgetsApi,
  categoriesApi,
  categoryRulesApi,
  tagsApi,
  transactionsApi,
  type Budget,
  type Category,
  type CategoryRule,
  type NewTransaction,
  type PopularTag,
  type Transaction,
} from "@/lib/api"
import { pendingTransactions, queueTransaction, sendPendingTransactions } from "@/lib/offlineQueue"
import { todayLocal } from "@/lib/utils"

// How far back suggestions and quick picks look
const RECENT_TRANSACTIONS = 300

interface TransactionSheetContextType {
  openAdd: (prefill?: Partial<TransactionFormValues>) => void
  openEdit: (transaction: Transaction) => void
  // Deletes straight away and offers Undo
  deleteTransaction: (transaction: Transaction) => Promise<void>
  // Changes whenever transactions are added, edited or deleted, so pages can reload
  version: number
  notifyChanged: () => void
  // Shows a message in the same place as the transaction messages
  showMessage: ReturnType<typeof useFlashMessage>["showMessage"]
}

const TransactionSheetContext = createContext<TransactionSheetContextType | undefined>(undefined)

// One add and edit form for every page, opened from the floating add button,
// the Transactions page and anywhere else that records a transaction
export function TransactionSheetProvider({ children }: { children: ReactNode }) {
  const { accountId } = useAccount()
  const { message, showMessage, showError, clearMessage } = useFlashMessage()
  const [version, setVersion] = useState(0)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [initialValues, setInitialValues] = useState<TransactionFormValues>(EMPTY_TRANSACTION)
  // Remounts the form so it starts from initialValues each time it opens
  const [formKey, setFormKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [pendingCount, setPendingCount] = useState(() => pendingTransactions().length)

  const [categories, setCategories] = useState<Category[]>([])
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [popularTags, setPopularTags] = useState<PopularTag[]>([])
  const [rules, setRules] = useState<CategoryRule[]>([])
  const [recent, setRecent] = useState<Transaction[]>([])

  const notifyChanged = useCallback(() => setVersion((v) => v + 1), [])

  // Sends anything added without a signal as soon as the phone is back online
  const sendPending = useCallback(async () => {
    if (pendingTransactions().length === 0) return
    const { sent, rejected } = await sendPendingTransactions()
    setPendingCount(pendingTransactions().length)
    if (sent > 0) {
      notifyChanged()
      showMessage("success", `Sent ${sent} transaction${sent === 1 ? "" : "s"} you added while offline`)
    }
    if (rejected > 0) showMessage("error", `${rejected} transaction${rejected === 1 ? "" : "s"} added while offline could not be saved`)
  }, [notifyChanged, showMessage])

  useEffect(() => {
    if (!accountId) return
    sendPending()
    window.addEventListener("online", sendPending)
    return () => window.removeEventListener("online", sendPending)
  }, [accountId, sendPending])

  // Fresh lists each time the form opens, as they change on other pages
  function loadFormData() {
    if (!accountId) return
    categoriesApi.list(accountId).then((r) => setCategories(r.data || [])).catch(() => {})
    budgetsApi.list(accountId).then((r) => setBudgets(r.data || [])).catch(() => {})
    tagsApi.popular(accountId).then((r) => setPopularTags(r.data || [])).catch(() => {})
    categoryRulesApi.list().then((r) => setRules(r.data || [])).catch(() => {})
    transactionsApi.list(accountId, { date_from: "2000-01-01", limit: String(RECENT_TRANSACTIONS) })
      .then((r) => setRecent(r.data || []))
      .catch(() => {})
  }

  function show(values: TransactionFormValues, transaction: Transaction | null) {
    setInitialValues(values)
    setEditing(transaction)
    setFormKey((k) => k + 1)
    // An old message would cover the form's buttons on a phone
    clearMessage()
    setOpen(true)
  }

  const openAdd = useCallback((prefill?: Partial<TransactionFormValues>) => {
    loadFormData()
    show({ ...EMPTY_TRANSACTION, date: todayLocal(), ...prefill }, null)
  }, [accountId])

  const openEdit = useCallback((transaction: Transaction) => {
    loadFormData()
    show(valuesFromTransaction(transaction), transaction)
  }, [accountId])

  const deleteTransaction = useCallback(async (transaction: Transaction) => {
    try {
      await transactionsApi.delete(transaction.id)
    } catch (error) {
      showError(error, "Could not delete the transaction")
      return
    }
    setOpen(false)
    notifyChanged()
    const name = transaction.description ? `"${transaction.description}"` : "Transaction"
    showMessage("success", `${name} deleted`, {
      label: "Undo",
      onClick: async () => {
        try {
          await transactionsApi.restore(transaction.id)
          notifyChanged()
          showMessage("success", `${name} is back`)
        } catch (error) {
          showError(error, "Could not undo the delete")
        }
      },
    })
  }, [notifyChanged, showMessage, showError])

  // After a save, offers to make (or correct) the rule that files this
  // description, when the category chosen differs from what was suggested
  function ruleOffer(values: TransactionFormValues, meta: TransactionFormMeta): { text: string; action: FlashMessageAction } | null {
    const description = values.description.trim()
    const category = categories.find((c) => String(c.id) === values.category_id)
    if (!description || !category) return null
    const existingRule = findMatchingRule(rules, description, values.type)
    if (existingRule?.category_id === category.id) return null
    if (!existingRule && !meta.correctedSuggestion) return null
    const pattern = existingRule?.pattern || suggestRulePattern(description)
    if (!pattern) return null
    return {
      text: `Saved. Always file "${pattern}" under ${category.name}?`,
      action: {
        label: "Always",
        onClick: async () => {
          try {
            if (existingRule) await categoryRulesApi.delete(existingRule.id)
            const created = await categoryRulesApi.create({ pattern, category_id: category.id })
            setRules((current) => [...current.filter((r) => r.id !== existingRule?.id), { ...created.data, category }])
            showMessage("success", `"${pattern}" now goes to ${category.name}`)
          } catch (error) {
            showError(error, "Could not save the rule")
          }
        },
      },
    }
  }

  function showSaved(values: TransactionFormValues, meta: TransactionFormMeta) {
    const offer = ruleOffer(values, meta)
    if (offer) showMessage("success", offer.text, offer.action)
    else showMessage("success", "Transaction saved")
  }

  async function handleSubmit(values: TransactionFormValues, meta: TransactionFormMeta) {
    const shared = {
      description: values.description,
      date: values.date,
      notes: values.notes,
      tags: JSON.stringify(values.tags),
    }
    setSaving(true)
    try {
      if (editing) {
        // 0 clears the category or budget; savings and credit transactions
        // keep their money fields, which only change from their own page
        await transactionsApi.update(editing.id, {
          ...shared,
          category_id: values.category_id ? parseInt(values.category_id) : 0,
          budget_id: values.budget_id ? parseInt(values.budget_id) : 0,
          ...(isLinkedTransaction(editing) ? {} : {
            amount: values.amount,
            type: values.type,
            account_type: values.account_type,
          }),
        })
        showSaved(values, meta)
      } else {
        const transaction: NewTransaction = {
          ...shared,
          category_id: values.category_id ? parseInt(values.category_id) : undefined,
          budget_id: values.budget_id ? parseInt(values.budget_id) : undefined,
          amount: values.amount,
          type: values.type,
          account_type: values.account_type,
        }
        try {
          await transactionsApi.create(transaction)
          showSaved(values, meta)
        } catch (error) {
          if (!(error instanceof NetworkError)) throw error
          queueTransaction(transaction)
          setPendingCount(pendingTransactions().length)
          showMessage("success", "No signal, so it's saved on this phone and will be sent when you're back online")
        }
      }
    } catch (error) {
      showError(error, "Could not save the transaction")
      return
    } finally {
      setSaving(false)
    }
    setOpen(false)
    notifyChanged()
  }

  return (
    <TransactionSheetContext.Provider value={{ openAdd, openEdit, deleteTransaction, version, notifyChanged, showMessage }}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100%-1.5rem)] max-w-xl max-h-[calc(100dvh-2rem)] overflow-y-auto overflow-x-hidden rounded-2xl p-4 sm:p-6 grid-cols-[minmax(0,1fr)]">
          <DialogHeader className="text-left">
            <DialogTitle>{editing ? "Edit transaction" : "New transaction"}</DialogTitle>
            <DialogDescription className="sr-only">{editing ? "Change or delete this transaction" : "Record money in or out"}</DialogDescription>
          </DialogHeader>
          <TransactionForm
            key={formKey}
            editing={editing}
            initialValues={initialValues}
            categories={categories}
            budgets={budgets}
            popularTags={popularTags}
            rules={rules}
            recent={recent}
            saving={saving}
            onSubmit={handleSubmit}
            onCancel={() => setOpen(false)}
            onDelete={editing ? () => deleteTransaction(editing) : undefined}
            onAddAgain={(values) => show({ ...values, date: todayLocal() }, null)}
          />
        </DialogContent>
      </Dialog>
      {pendingCount > 0 && (
        <button
          type="button"
          onClick={sendPending}
          className="fixed top-[calc(5rem+env(safe-area-inset-top))] lg:top-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-full border glass-strong px-3 py-1.5 text-xs font-medium shadow-lg"
        >
          <CloudOff className="h-3.5 w-3.5" />
          {pendingCount} waiting to send · Try now
        </button>
      )}
      <FlashMessage message={message} floating />
    </TransactionSheetContext.Provider>
  )
}

export function useTransactionSheet() {
  const context = useContext(TransactionSheetContext)
  if (!context) throw new Error("useTransactionSheet must be used inside a TransactionSheetProvider")
  return context
}
