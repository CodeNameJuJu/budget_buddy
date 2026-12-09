import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Wallet } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { dashboardApi, type SafeToSpend } from "@/lib/api"
import { useTheme } from "@/contexts/ThemeContext"
import { cn, formatCurrency, formatDate } from "@/lib/utils"

// "How much can I spend until payday?" Income received this month, minus
// what has been spent, minus what is still planned in budgets and bills.
export default function SafeToSpendCard() {
  const { theme } = useTheme()
  const navigate = useNavigate()
  const isLight = theme === "light"
  const mutedText = isLight ? "text-[#6C7A73]" : "text-[#B5AD9F]"
  const strongText = isLight ? "text-[#1F2A24]" : "text-[#EDEBE6]"

  const [data, setData] = useState<SafeToSpend | null>(null)
  const [hasError, setHasError] = useState(false)

  useEffect(() => {
    dashboardApi.safeToSpend()
      .then((response) => setData(response.data))
      .catch(() => setHasError(true))
  }, [])

  function lastDayOfCycle(nextCycleStart: string): string {
    const date = new Date(nextCycleStart)
    date.setDate(date.getDate() - 1)
    return formatDate(date)
  }

  /* -------------------------------- */
  /* RENDER METHODS */
  /* -------------------------------- */

  function renderFigure(label: string, value: string) {
    return (
      <div>
        <p className={cn("text-xs", mutedText)}>{label}</p>
        <p className={cn("text-sm font-semibold", strongText)}>{formatCurrency(value)}</p>
      </div>
    )
  }

  function renderIncomeNote(safeToSpend: SafeToSpend) {
    const received = parseFloat(safeToSpend.income_received)
    const next = safeToSpend.expected_income[0]
    if (next) {
      return (
        <p className={cn("text-xs", mutedText)}>
          {next.description} of {formatCurrency(next.amount)} is expected on {formatDate(next.pay_date)}. It counts once it has been paid.
        </p>
      )
    }
    if (received === 0) {
      return (
        <p className={cn("text-xs", mutedText)}>
          No income recorded this month yet.{" "}
          <button type="button" className="underline hover:no-underline" onClick={() => navigate("/budgets?tab=income")}>
            Add your regular income
          </button>{" "}
          so it is recorded for you every payday.
        </p>
      )
    }
    return null
  }

  function render() {
    if (hasError || !data) return null
    const amount = parseFloat(data.amount)
    const isOver = amount < 0
    return (
      <Card className="glass-card tone-edge tone-green mb-6" data-tutorial="safe-to-spend">
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className={cn("text-sm font-medium", mutedText)}>Safe to spend until {lastDayOfCycle(data.next_cycle_start)}</p>
              <p className={cn("text-3xl sm:text-4xl font-bold", isOver ? "text-red-400" : strongText)}>{formatCurrency(data.amount)}</p>
              <p className={cn("text-sm", mutedText)}>
                {isOver
                  ? "You have spent or planned more than has come in this month."
                  : `About ${formatCurrency(data.per_day)} a day for the next ${data.days_left} day${data.days_left === 1 ? "" : "s"}`}
              </p>
            </div>
            <div className="hidden sm:flex p-3 rounded-full bg-[#6BAF92]/20 text-[#6BAF92]">
              <Wallet className="h-6 w-6" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {renderFigure("Received", data.income_received)}
            {renderFigure("Spent", data.spent)}
            {renderFigure("Set aside for budgets and bills", data.set_aside)}
          </div>
          {renderIncomeNote(data)}
          {parseFloat(data.set_aside) > 0 && (
            <Button variant="link" className="h-auto p-0 text-xs" onClick={() => navigate("/budgets")}>See what's set aside</Button>
          )}
        </CardContent>
      </Card>
    )
  }

  return render()
}
