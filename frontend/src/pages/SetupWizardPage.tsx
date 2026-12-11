import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { ArrowLeft, ArrowRight, Check, CalendarDays, Plus, Receipt, Tags, Target, Trash2, Sparkles, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { accountMergeApi, accountsApi, onboardingApi, type AccountMergeToken, type OnboardingRequest } from "@/lib/api"
import { customCategoryColour, suggestedCategories } from "@/lib/onboardingSuggestions"
import { tourSteps } from "@/lib/tutorialSteps"
import { markReleaseNotesSeen } from "@/lib/releaseNotes"
import { useTutorial } from "@/contexts/TutorialContext"
import { useTheme } from "@/contexts/ThemeContext"
import { cn, formatCurrency } from "@/lib/utils"

type StepId = "payday" | "categories" | "bills" | "limits" | "review"

const STEPS: { id: StepId; label: string; icon: typeof Tags }[] = [
  { id: "payday", label: "Payday", icon: CalendarDays },
  { id: "categories", label: "Categories", icon: Tags },
  { id: "bills", label: "Bills", icon: Receipt },
  { id: "limits", label: "Limits", icon: Target },
  { id: "review", label: "Review", icon: Check },
]

interface ChosenCategory {
  name: string
  type: "income" | "expense"
  colour: string
}

interface BillRow {
  key: number
  description: string
  amount: string
  dueDay: string
  category: string
}

function ordinal(day: number): string {
  if (day >= 11 && day <= 13) return `${day}th`
  switch (day % 10) {
    case 1: return `${day}st`
    case 2: return `${day}nd`
    case 3: return `${day}rd`
    default: return `${day}th`
  }
}

function toAmount(value: string): number {
  const amount = parseFloat(value)
  return isNaN(amount) ? 0 : amount
}

export default function SetupWizardPage() {
  const navigate = useNavigate()
  const { startTutorial } = useTutorial()
  const { theme } = useTheme()
  const isLight = theme === "light"
  const mutedText = isLight ? "text-[#6C7A73]" : "text-[#B5AD9F]"
  const strongText = isLight ? "text-[#1F2A24]" : "text-[#EDEBE6]"
  const accentText = isLight ? "text-[#6BAF92]" : "text-[#88B39B]"

  const [stepIndex, setStepIndex] = useState(0)
  const [isFinished, setIsFinished] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [billingDay, setBillingDay] = useState(25)
  const [takeHomePay, setTakeHomePay] = useState("")
  const [isAlreadyPaid, setIsAlreadyPaid] = useState(true)
  // A partner's invite waiting for this user; joining replaces setup
  const [invite, setInvite] = useState<AccountMergeToken | null>(null)
  const [isJoining, setIsJoining] = useState(false)
  const [chosen, setChosen] = useState<ChosenCategory[]>([])
  const [customName, setCustomName] = useState("")
  const [customType, setCustomType] = useState<"income" | "expense">("expense")
  const [bills, setBills] = useState<BillRow[]>([])
  const [seededCategories, setSeededCategories] = useState<string[]>([])
  const [nextBillKey, setNextBillKey] = useState(1)
  const [limits, setLimits] = useState<Record<string, string>>({})

  const step = STEPS[stepIndex].id
  const expenseCategories = chosen.filter((c) => c.type === "expense")
  const completeBills = bills.filter((b) => b.description.trim() && toAmount(b.amount) > 0 && b.category)
  const categoriesWithBills = new Set(completeBills.map((b) => b.category))
  const limitCategories = expenseCategories.filter((c) => !categoriesWithBills.has(c.name))

  const budgetTotal = useMemo(() => {
    const billTotal = completeBills.reduce((sum, b) => sum + toAmount(b.amount), 0)
    const limitTotal = limitCategories.reduce((sum, c) => sum + toAmount(limits[c.name] || ""), 0)
    return billTotal + limitTotal
  }, [completeBills, limitCategories, limits])

  // Anyone already set up goes straight to the app
  useEffect(() => {
    accountsApi.getMyAccount()
      .then((response) => {
        const account = response.data?.[0]
        if (account?.onboarding_completed_at) navigate("/", { replace: true })
        if (account?.billing_cycle_day) setBillingDay(account.billing_cycle_day)
      })
      .catch(() => undefined)
    accountMergeApi.getPending()
      .then((response) => setInvite(response.data?.[0] || null))
      .catch(() => undefined)
  }, [])

  function isChosen(name: string): boolean {
    return chosen.some((c) => c.name.toLowerCase() === name.toLowerCase())
  }

  function toggleCategory(category: ChosenCategory) {
    if (isChosen(category.name)) {
      setChosen(chosen.filter((c) => c.name !== category.name))
      setBills(bills.filter((b) => b.category !== category.name))
      setSeededCategories(seededCategories.filter((name) => name !== category.name))
      return
    }
    setChosen([...chosen, category])
  }

  function addCustomCategory() {
    const name = customName.trim()
    if (!name || isChosen(name)) return
    setChosen([...chosen, { name, type: customType, colour: customCategoryColour }])
    setCustomName("")
  }

  // Offer the usual bills for newly chosen fixed-cost categories once, so the
  // user only has to fill in amounts
  function seedBills() {
    let key = nextBillKey
    const newRows: BillRow[] = []
    const seeded: string[] = []
    for (const category of expenseCategories) {
      if (seededCategories.includes(category.name)) continue
      const suggestion = suggestedCategories.find((s) => s.name === category.name)
      for (const description of suggestion?.isUsuallyFixed ? suggestion.bills || [] : []) {
        newRows.push({ key: key++, description, amount: "", dueDay: "", category: category.name })
      }
      seeded.push(category.name)
    }
    setBills([...bills, ...newRows])
    setSeededCategories([...seededCategories, ...seeded])
    setNextBillKey(key)
  }

  function addBill() {
    setBills([...bills, { key: nextBillKey, description: "", amount: "", dueDay: "", category: expenseCategories[0]?.name || "" }])
    setNextBillKey(nextBillKey + 1)
  }

  function updateBill(key: number, changes: Partial<BillRow>) {
    setBills(bills.map((b) => (b.key === key ? { ...b, ...changes } : b)))
  }

  function goNext() {
    setError(null)
    const nextStep = STEPS[stepIndex + 1]?.id
    if (nextStep === "bills") seedBills()
    // Skip steps that have nothing to ask
    if (nextStep === "bills" && expenseCategories.length === 0) {
      setStepIndex(STEPS.findIndex((s) => s.id === "review"))
      return
    }
    if (nextStep === "limits" && limitCategories.length === 0) {
      setStepIndex(stepIndex + 2)
      return
    }
    setStepIndex(stepIndex + 1)
  }

  function goBack() {
    setError(null)
    const previousStep = STEPS[stepIndex - 1]?.id
    if (step === "review" && expenseCategories.length === 0) {
      setStepIndex(STEPS.findIndex((s) => s.id === "categories"))
      return
    }
    if (previousStep === "limits" && limitCategories.length === 0) {
      setStepIndex(stepIndex - 2)
      return
    }
    setStepIndex(stepIndex - 1)
  }

  function buildRequest(): OnboardingRequest {
    return {
      billing_cycle_day: billingDay,
      income: toAmount(takeHomePay) > 0 ? { amount: takeHomePay, already_paid: isAlreadyPaid } : undefined,
      categories: chosen.map((c) => ({
        name: c.name,
        type: c.type,
        colour: c.colour,
        limit: c.type === "expense" && !categoriesWithBills.has(c.name) && toAmount(limits[c.name] || "") > 0 ? limits[c.name] : undefined,
      })),
      bills: completeBills.map((b) => ({
        description: b.description.trim(),
        amount: b.amount,
        due_day: b.dueDay ? Number(b.dueDay) : undefined,
        category: b.category,
      })),
    }
  }

  async function submit(request: OnboardingRequest, onDone: () => void) {
    setIsSubmitting(true)
    setError(null)
    try {
      await onboardingApi.complete(request)
      // A new account has nothing to catch up on, so What's new waits for the next update
      markReleaseNotesSeen()
      onDone()
    } catch (err) {
      const message = err instanceof Error ? err.message : ""
      // Already set up (for example from another tab) - nothing left to do here
      if (message.includes("already been completed")) {
        navigate("/", { replace: true })
        return
      }
      setError(message || "Could not save your setup. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  function handleFinish() {
    submit(buildRequest(), () => setIsFinished(true))
  }

  function handleSkip() {
    submit({ billing_cycle_day: billingDay, categories: [], bills: [] }, () => navigate("/", { replace: true }))
  }

  // Joining moves this (still empty) account into the partner's shared account,
  // which is already set up
  async function handleJoinPartner() {
    if (!invite) return
    setIsJoining(true)
    setError(null)
    try {
      await accountMergeApi.accept({ token: invite.token })
      navigate("/", { replace: true })
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Could not join the shared account. Please try again.")
    } finally {
      setIsJoining(false)
    }
  }

  function handleStartTour() {
    startTutorial(tourSteps)
    navigate("/", { replace: true })
  }

  /* -------------------------------- */
  /* RENDER METHODS */
  /* -------------------------------- */

  function renderStepHeader(title: string, description: string) {
    return (
      <div className="space-y-1">
        <h2 className={cn("text-xl sm:text-2xl font-semibold", strongText)}>{title}</h2>
        <p className={cn("text-sm", mutedText)}>{description}</p>
      </div>
    )
  }

  function renderProgress() {
    return (
      <ol className="flex items-center gap-1 sm:gap-2" aria-label="Setup progress">
        {STEPS.map((s, index) => {
          const isDone = index < stepIndex
          const isCurrent = index === stepIndex
          return (
            <li key={s.id} className="flex items-center gap-1 sm:gap-2 flex-1">
              <div
                className={cn(
                  "h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 transition-colors",
                  isCurrent || isDone ? "bg-[#6BAF92] text-white" : isLight ? "bg-[#E6E0D6] text-[#6C7A73]" : "bg-[#38352F] text-[#B5AD9F]"
                )}
                aria-current={isCurrent ? "step" : undefined}
              >
                {isDone ? <Check className="h-4 w-4" /> : <s.icon className="h-4 w-4" />}
              </div>
              <span className={cn("hidden sm:inline text-xs font-medium", isCurrent ? strongText : mutedText)}>{s.label}</span>
              {index < STEPS.length - 1 && <div className={cn("h-px flex-1", isDone ? "bg-[#6BAF92]" : isLight ? "bg-[#E6E0D6]" : "bg-[#38352F]")} />}
            </li>
          )
        })}
      </ol>
    )
  }

  function renderPayday() {
    return (
      <div className="space-y-6">
        {renderStepHeader("When do you get paid?", "Your month starts on payday, and your budgets reset on this day every month.")}
        <div className="space-y-2">
          <label htmlFor="billing-day" className={cn("text-sm font-medium", mutedText)}>My month starts on the</label>
          <select
            id="billing-day"
            className="glass-input flex h-10 w-full sm:w-64 rounded-md border px-3 py-1 text-sm shadow-sm"
            value={billingDay}
            onChange={(e) => setBillingDay(Number(e.target.value))}
          >
            {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
              <option key={day} value={day}>{ordinal(day)} of the month</option>
            ))}
          </select>
          {billingDay >= 29 && (
            <p className={cn("text-xs", mutedText)}>In shorter months your budgets reset on the last day of the month instead.</p>
          )}
        </div>
        <div className="space-y-2">
          <label htmlFor="take-home-pay" className={cn("text-sm font-medium", mutedText)}>How much do you take home each month? (optional)</label>
          <Input
            id="take-home-pay"
            className="sm:w-64"
            type="number"
            min="0"
            step="0.01"
            placeholder="e.g. 25000"
            value={takeHomePay}
            onChange={(e) => setTakeHomePay(e.target.value)}
          />
          <p className={cn("text-xs", mutedText)}>We record it for you every payday, so you never have to add your salary by hand.</p>
          {toAmount(takeHomePay) > 0 && (
            <label className={cn("flex items-center gap-2 text-sm", mutedText)}>
              <input type="checkbox" checked={isAlreadyPaid} onChange={(e) => setIsAlreadyPaid(e.target.checked)} />
              I've already been paid this month
            </label>
          )}
        </div>
      </div>
    )
  }

  function renderCategoryChip(category: ChosenCategory) {
    const selected = isChosen(category.name)
    return (
      <button
        key={category.name}
        type="button"
        onClick={() => toggleCategory(category)}
        aria-pressed={selected}
        className={cn(
          "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors",
          selected
            ? "border-[#6BAF92] bg-[#6BAF92]/20 " + strongText
            : cn("glass-input", mutedText, "hover:border-[#6BAF92]/60")
        )}
      >
        <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: category.colour }} />
        {category.name}
        {selected && <Check className="h-3.5 w-3.5" />}
      </button>
    )
  }

  function renderCategories() {
    const customChosen = chosen.filter((c) => !suggestedCategories.some((s) => s.name === c.name))
    return (
      <div className="space-y-6">
        {renderStepHeader("What does your money go on?", "Pick the categories that fit you. You can rename, add or remove them later.")}
        <div className="space-y-2">
          <p className={cn("text-xs font-semibold uppercase tracking-wide", mutedText)}>Money in</p>
          <div className="flex flex-wrap gap-2">
            {suggestedCategories.filter((c) => c.type === "income").map(renderCategoryChip)}
          </div>
        </div>
        <div className="space-y-2">
          <p className={cn("text-xs font-semibold uppercase tracking-wide", mutedText)}>Money out</p>
          <div className="flex flex-wrap gap-2">
            {suggestedCategories.filter((c) => c.type === "expense").map(renderCategoryChip)}
          </div>
        </div>
        {customChosen.length > 0 && (
          <div className="space-y-2">
            <p className={cn("text-xs font-semibold uppercase tracking-wide", mutedText)}>Your own</p>
            <div className="flex flex-wrap gap-2">{customChosen.map(renderCategoryChip)}</div>
          </div>
        )}
        <div className="flex flex-col sm:flex-row gap-2">
          <Input
            placeholder="Add your own, e.g. Pet care"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                addCustomCategory()
              }
            }}
            aria-label="Category name"
          />
          <select
            className="glass-input flex h-9 rounded-md border px-3 py-1 text-sm shadow-sm sm:w-36"
            value={customType}
            onChange={(e) => setCustomType(e.target.value as "income" | "expense")}
            aria-label="Category type"
          >
            <option value="expense">Money out</option>
            <option value="income">Money in</option>
          </select>
          <Button type="button" variant="outline" onClick={addCustomCategory} disabled={!customName.trim()}>
            <Plus className="h-4 w-4 mr-1" />
            Add
          </Button>
        </div>
      </div>
    )
  }

  function renderBillRow(bill: BillRow) {
    return (
      <div key={bill.key} className="grid grid-cols-2 sm:grid-cols-[1.4fr_1fr_0.7fr_1.2fr_auto] gap-2 items-center">
        <Input
          className="col-span-2 sm:col-span-1"
          placeholder="e.g. Rent"
          value={bill.description}
          onChange={(e) => updateBill(bill.key, { description: e.target.value })}
          aria-label="Bill name"
        />
        <Input
          type="number"
          min="0"
          step="0.01"
          placeholder="Amount"
          value={bill.amount}
          onChange={(e) => updateBill(bill.key, { amount: e.target.value })}
          aria-label="Monthly amount"
        />
        <Input
          type="number"
          min="1"
          max="31"
          placeholder="Day"
          value={bill.dueDay}
          onChange={(e) => updateBill(bill.key, { dueDay: e.target.value })}
          aria-label="Day of the month it is paid"
        />
        <select
          className="glass-input flex h-9 w-full rounded-md border px-3 py-1 text-sm shadow-sm"
          value={bill.category}
          onChange={(e) => updateBill(bill.key, { category: e.target.value })}
          aria-label="Category"
        >
          {expenseCategories.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
        </select>
        <Button type="button" variant="ghost" size="icon" onClick={() => setBills(bills.filter((b) => b.key !== bill.key))} aria-label="Remove bill">
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    )
  }

  function renderBills() {
    return (
      <div className="space-y-6">
        {renderStepHeader("Your fixed monthly payments", "Debit orders, rent and subscriptions you pay every month. Their total becomes the budget for that category, so you don't have to guess.")}
        {bills.length > 0 && (
          <div className="space-y-3">
            <div className={cn("hidden sm:grid grid-cols-[1.4fr_1fr_0.7fr_1.2fr_auto] gap-2 text-xs font-medium", mutedText)}>
              <span>Bill</span><span>Amount</span><span>Day paid</span><span>Category</span><span className="w-9" />
            </div>
            {bills.map(renderBillRow)}
          </div>
        )}
        <Button type="button" variant="outline" onClick={addBill}>
          <Plus className="h-4 w-4 mr-1" />
          Add a bill
        </Button>
        <p className={cn("text-xs", mutedText)}>Leave the amount empty to skip a bill. You can add more at any time under Budgets and bills.</p>
      </div>
    )
  }

  function renderLimits() {
    return (
      <div className="space-y-6">
        {renderStepHeader("Set spending limits", "For spending that changes month to month, set how much you want to spend at most. Leave it empty if you only want to track it.")}
        <div className="space-y-3">
          {limitCategories.map((category) => (
            <div key={category.name} className="flex items-center gap-3">
              <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: category.colour }} />
              <label htmlFor={`limit-${category.name}`} className={cn("flex-1 text-sm", strongText)}>{category.name}</label>
              <Input
                id={`limit-${category.name}`}
                className="w-36"
                type="number"
                min="0"
                step="0.01"
                placeholder="No limit"
                value={limits[category.name] || ""}
                onChange={(e) => setLimits({ ...limits, [category.name]: e.target.value })}
              />
            </div>
          ))}
        </div>
      </div>
    )
  }

  function renderSummaryRow(label: string, value: string) {
    return (
      <div className="flex items-center justify-between py-2">
        <span className={cn("text-sm", mutedText)}>{label}</span>
        <span className={cn("text-sm font-medium", strongText)}>{value}</span>
      </div>
    )
  }

  function renderReview() {
    const budgetCount = expenseCategories.filter((c) => categoriesWithBills.has(c.name) || toAmount(limits[c.name] || "") > 0).length
    return (
      <div className="space-y-6">
        {renderStepHeader("Ready to go", "This is what we'll set up for you. Everything can be changed later.")}
        <div className="glass-divider divide-y rounded-xl border px-4">
          {renderSummaryRow("Month starts on", `the ${ordinal(billingDay)}`)}
          {toAmount(takeHomePay) > 0 && renderSummaryRow("Take-home pay each month", formatCurrency(toAmount(takeHomePay)))}
          {renderSummaryRow("Categories", String(chosen.length))}
          {renderSummaryRow("Bills", String(completeBills.length))}
          {renderSummaryRow("Budgets", String(budgetCount))}
          {renderSummaryRow("Planned spending each month", formatCurrency(budgetTotal))}
        </div>
        {chosen.length === 0 && (
          <p className={cn("text-sm", mutedText)}>You haven't picked any categories. That's fine - you can add them later under Budgets and bills.</p>
        )}
      </div>
    )
  }

  function renderFinished() {
    return (
      <div className="space-y-6 text-center py-6">
        <div className="mx-auto h-14 w-14 rounded-full bg-[#6BAF92] text-white flex items-center justify-center">
          <Sparkles className="h-7 w-7" />
        </div>
        <div className="space-y-2">
          <h2 className={cn("text-2xl font-semibold", strongText)}>You're all set</h2>
          <p className={cn("text-sm", mutedText)}>
            Next, add what you spend as it happens. Each month, capture your bills from Budgets and bills with one click.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 justify-center">
          <Button onClick={handleStartTour}>Show me around</Button>
          <Button variant="outline" onClick={() => navigate("/", { replace: true })}>Go to my dashboard</Button>
        </div>
      </div>
    )
  }

  function renderInvite(pendingInvite: AccountMergeToken) {
    return (
      <div className="space-y-6 text-center py-4">
        <div className="mx-auto h-14 w-14 rounded-full bg-[#6BAF92] text-white flex items-center justify-center">
          <Users className="h-7 w-7" />
        </div>
        <div className="space-y-2">
          <h2 className={cn("text-2xl font-semibold", strongText)}>You've been invited</h2>
          <p className={cn("text-sm", mutedText)}>
            {pendingInvite.from_email} has invited you to share their budget. Join to see and manage the same budgets, bills and transactions together.
          </p>
        </div>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <div className="flex flex-col sm:flex-row gap-2 justify-center">
          <Button onClick={handleJoinPartner} disabled={isJoining}>{isJoining ? "Joining..." : "Join their account"}</Button>
          <Button variant="outline" onClick={() => setInvite(null)} disabled={isJoining}>Set up my own instead</Button>
        </div>
      </div>
    )
  }

  function renderStep() {
    switch (step) {
      case "payday": return renderPayday()
      case "categories": return renderCategories()
      case "bills": return renderBills()
      case "limits": return renderLimits()
      default: return renderReview()
    }
  }

  function renderNavigation() {
    const isLast = step === "review"
    return (
      <div className="flex items-center justify-between gap-2 pt-2">
        {stepIndex > 0 ? (
          <Button type="button" variant="ghost" onClick={goBack} disabled={isSubmitting}>
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back
          </Button>
        ) : <span />}
        {isLast ? (
          <Button type="button" onClick={handleFinish} disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : "Finish setup"}
          </Button>
        ) : (
          <Button type="button" onClick={goNext} disabled={isSubmitting}>
            Next
            <ArrowRight className="h-4 w-4 ml-1" />
          </Button>
        )}
      </div>
    )
  }

  function render() {
    return (
      <div className="app-backdrop min-h-screen flex items-start sm:items-center justify-center px-4 py-8 sm:px-6 mobile-safe-area transition-colors duration-300">
        <div className="glass-card w-full max-w-2xl space-y-6 p-5 sm:p-8">
          <div className="flex items-center justify-between gap-4">
            <span className={cn("brand-name text-xl flex items-center gap-2", accentText)}>
              <img src="/logo.svg" alt="" className="h-10 w-10" />
              Bêre Bietjie
            </span>
            {!isFinished && !invite && (
              <button type="button" onClick={handleSkip} disabled={isSubmitting} className={cn("text-sm hover:underline", mutedText)}>
                Skip setup
              </button>
            )}
          </div>
          {invite && !isFinished ? renderInvite(invite) : isFinished ? renderFinished() : (
            <>
              {renderProgress()}
              {renderStep()}
              {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
              {renderNavigation()}
            </>
          )}
        </div>
      </div>
    )
  }

  return render()
}
