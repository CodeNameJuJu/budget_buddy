import { useEffect, useState } from "react"
import { History } from "lucide-react"
import { IconChip } from "@/components/ui/icon-chip"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { historyApi, type CycleHistory } from "@/lib/api"
import { useTheme } from "@/contexts/ThemeContext"
import { cn, formatCurrency, formatDate } from "@/lib/utils"

const MONTHS_SHOWN = 6

function cycleLabel(cycle: CycleHistory): string {
  return `${formatDate(cycle.cycle_start)} - ${formatDate(cycle.cycle_end)}`
}

function shortMonth(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString("en-ZA", { month: "short", year: "2-digit" })
}

// Past pay months: what came in and went out, how each budget did, and what
// each bill cost month by month. Opened from the month in review alert.
export default function HistoryPage() {
  const { theme } = useTheme()
  const isLight = theme === "light"
  const mutedText = isLight ? "text-[#6C7A73]" : "text-[#B5AD9F]"
  const strongText = isLight ? "text-[#1F2A24]" : "text-[#EDEBE6]"

  const [history, setHistory] = useState<CycleHistory[]>([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    historyApi.list(MONTHS_SHOWN)
      .then((response) => {
        const cycles = response.data || []
        setHistory(cycles)
        // Start on the last full month when there is one
        setSelectedIndex(cycles.length > 1 ? 1 : 0)
      })
      .catch((err) => setError(err instanceof Error && err.message ? err.message : "Could not load your history"))
      .finally(() => setIsLoading(false))
  }, [])

  // Every bill seen in any of the months, for the price trend table
  const billNames = Array.from(new Map(history.flatMap((c) => c.bills.map((b) => [b.recurring_id, b.description] as const))).entries())

  /* -------------------------------- */
  /* RENDER METHODS */
  /* -------------------------------- */

  function renderFigure(label: string, value: number, className?: string) {
    return (
      // A row with the label beside the amount on phones, a column from sm up
      <div className="flex items-baseline justify-between gap-3 sm:block">
        <p className={cn("text-sm sm:text-xs", mutedText)}>{label}</p>
        <p className={cn("text-base sm:text-lg font-semibold whitespace-nowrap", className || strongText)}>{formatCurrency(value)}</p>
      </div>
    )
  }

  function renderMonthPicker() {
    return (
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Month">
        {history.map((cycle, index) => (
          <button
            key={cycle.cycle_start}
            type="button"
            role="tab"
            aria-selected={selectedIndex === index}
            onClick={() => setSelectedIndex(index)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs transition-colors",
              selectedIndex === index ? "border-[#6BAF92] bg-[#6BAF92]/20 " + strongText : cn("glass-input", mutedText)
            )}
          >
            {index === 0 ? "This month" : shortMonth(cycle.cycle_start)}
          </button>
        ))}
      </div>
    )
  }

  function renderSummary(cycle: CycleHistory) {
    const income = parseFloat(cycle.income)
    const spent = parseFloat(cycle.spent)
    const net = income - spent
    return (
      <Card className="glass-card border">
        <CardHeader className="pb-2">
          <CardTitle className={cn("text-base", strongText)}>{cycleLabel(cycle)}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
          {renderFigure("Came in", income)}
          {renderFigure("Went out", spent)}
          {renderFigure(net >= 0 ? "Saved" : "Overspent", Math.abs(net), net >= 0 ? (isLight ? "text-[#6BAF92]" : "text-[#A8D5BA]") : "text-red-400")}
        </CardContent>
      </Card>
    )
  }

  function renderBudgets(cycle: CycleHistory) {
    if (cycle.budgets.length === 0) return null
    return (
      <Card className="glass-card border">
        <CardHeader className="pb-2">
          <CardTitle className={cn("text-base", strongText)}>Budgets</CardTitle>
          <p className={cn("text-xs", mutedText)}>Planned uses each budget's current amount.</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {cycle.budgets.map((budget) => {
            const planned = parseFloat(budget.planned)
            const spent = parseFloat(budget.spent)
            const isOver = spent > planned
            const percentage = planned > 0 ? Math.min((spent / planned) * 100, 100) : 0
            return (
              <div key={budget.budget_id} className="space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
                  <span className={cn("font-medium", strongText)}>{budget.name}</span>
                  <span className={isOver ? "text-red-400" : mutedText}>
                    {formatCurrency(spent)} of {formatCurrency(planned)}
                    {isOver && ` (${formatCurrency(spent - planned)} over)`}
                  </span>
                </div>
                <div className="h-2 rounded-full overflow-hidden progress-track">
                  <div className={cn("h-full rounded-full", isOver ? "bg-red-400" : "bg-[#6BAF92]")} style={{ width: `${percentage}%` }} />
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>
    )
  }

  function renderBillTrends() {
    if (billNames.length === 0) return null
    const months = [...history].reverse()
    return (
      <Card className="glass-card border">
        <CardHeader className="pb-2">
          <CardTitle className={cn("text-base", strongText)}>What your bills cost</CardTitle>
          <p className={cn("text-xs", mutedText)}>Captured amounts per month. A change from the month before is highlighted.</p>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className={mutedText}>
                <th className="text-left font-medium py-2 pr-3">Bill</th>
                {months.map((cycle) => <th key={cycle.cycle_start} className="text-right font-medium py-2 px-2 whitespace-nowrap">{shortMonth(cycle.cycle_start)}</th>)}
              </tr>
            </thead>
            <tbody>
              {billNames.map(([billID, name]) => {
                let previous: number | null = null
                return (
                  <tr key={billID} className="border-t glass-divider">
                    <td className={cn("py-2 pr-3", strongText)}>{name}</td>
                    {months.map((cycle) => {
                      const payment = cycle.bills.find((b) => b.recurring_id === billID)
                      const amount = payment ? parseFloat(payment.amount) : null
                      const changed = amount !== null && previous !== null && amount !== previous
                      const wentUp = changed && amount! > previous!
                      if (amount !== null) previous = amount
                      return (
                        <td key={cycle.cycle_start} className={cn("py-2 px-2 text-right whitespace-nowrap", changed ? (wentUp ? "text-red-400 font-medium" : "text-[#6BAF92] font-medium") : mutedText)}>
                          {amount === null ? "-" : formatCurrency(amount)}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    )
  }

  function render() {
    const cycle = history[selectedIndex]
    return (
      <div className="space-y-6">
        <div>
          <h1 className={cn("text-2xl font-bold tracking-tight flex items-center gap-3 mb-2", strongText)}>
            <IconChip icon={History} size="lg" />
            History
          </h1>
          <p className={mutedText}>How each pay month went</p>
        </div>
        {isLoading && <p className={cn("text-center py-8", mutedText)}>Loading...</p>}
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        {!isLoading && cycle && (
          <>
            {renderMonthPicker()}
            {renderSummary(cycle)}
            {renderBudgets(cycle)}
            {renderBillTrends()}
          </>
        )}
      </div>
    )
  }

  return render()
}
