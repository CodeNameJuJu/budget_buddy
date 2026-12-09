import { useEffect, useState } from "react"
import { TrendingUp, TrendingDown, DollarSign, Target, AlertCircle, CheckCircle, BarChart3 } from "lucide-react"
import { IconChip } from "@/components/ui/icon-chip"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { analyticsApi, type SpendingTrend, type CategoryBreakdown, type FinancialHealth } from "@/lib/analytics"
import type { Account } from "@/lib/api"
import { useAccount } from "@/contexts/AccountContext"
import { formatCurrency, formatPercentage } from "@/lib/utils"
import SpendingTrendsChart from "@/components/charts/SpendingTrendsChart"
import CategoryBreakdownChart from "@/components/charts/CategoryBreakdownChart"
import FinancialHealthGauge from "@/components/charts/FinancialHealthGauge"
import { useTheme } from "@/contexts/ThemeContext"
import { cn } from "@/lib/utils"

export default function AnalyticsPage() {
  const { accountId } = useAccount()
  const [trends, setTrends] = useState<SpendingTrend[]>([])
  const [categoryBreakdown, setCategoryBreakdown] = useState<CategoryBreakdown[]>([])
  const [financialHealth, setFinancialHealth] = useState<FinancialHealth | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedPeriod, setSelectedPeriod] = useState("current_cycle")
  const { theme } = useTheme()

  // Latest and previous billing cycles from the trends series, used for the
  // summary cards and cycle-over-cycle comparison
  const latestTrend = trends.length > 0 ? trends[trends.length - 1] : null
  const previousTrend = trends.length > 1 ? trends[trends.length - 2] : null

  function percentChange(current: string, previous: string | undefined): number | null {
    if (previous === undefined) return null
    const currentValue = parseFloat(current)
    const previousValue = parseFloat(previous)
    if (!isFinite(currentValue) || !isFinite(previousValue) || previousValue === 0) return null
    return ((currentValue - previousValue) / Math.abs(previousValue)) * 100
  }


  useEffect(() => {
    if (accountId) {
      loadAnalytics()
    }
  }, [accountId, selectedPeriod])


  // Only the first load shows the loading state, so reloading after a change
  // keeps the page on screen instead of jumping back to the top
  async function loadAnalytics() {
    if (!accountId) return
    
    try {
      const [trendsRes, categoryRes, healthRes] = await Promise.all([
        analyticsApi.trends(accountId, 6),
        analyticsApi.categoryBreakdown(accountId, selectedPeriod),
        analyticsApi.financialHealth(accountId),
      ])
      
      setTrends(trendsRes.data || [])
      setCategoryBreakdown(categoryRes.data || [])
      setFinancialHealth(healthRes.data)
    } catch (error) {
      console.error("Failed to load analytics", error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className={theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"}>Loading analytics...</p>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className={cn(
          "text-2xl font-bold tracking-tight flex items-center gap-3 mb-2",
          theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"
        )}>
          <IconChip icon={BarChart3} size="lg" />
          Analytics
        </h1>
        <p className={theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"}>Insights into your financial patterns</p>
      </div>

      {/* Cycle summary */}
      {latestTrend && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
          {[
            {
              label: "Income this cycle",
              tone: "tone-green",
              value: latestTrend.income,
              change: percentChange(latestTrend.income, previousTrend?.income),
              higherIsBetter: true,
              icon: <TrendingUp className="h-4 w-4" />
            },
            {
              label: "Spent this cycle",
              tone: "tone-terracotta",
              value: latestTrend.expenses,
              change: percentChange(latestTrend.expenses, previousTrend?.expenses),
              higherIsBetter: false,
              icon: <TrendingDown className="h-4 w-4" />
            },
            {
              label: "Net savings this cycle",
              tone: "tone-gold",
              className: "col-span-2 md:col-span-1",
              value: latestTrend.savings,
              change: percentChange(latestTrend.savings, previousTrend?.savings),
              higherIsBetter: true,
              icon: <DollarSign className="h-4 w-4" />
            }
          ].map(card => {
            const isPositiveChange = card.change !== null && (card.higherIsBetter ? card.change >= 0 : card.change <= 0)
            return (
              <Card key={card.label} className={cn(
                "border",
                "glass-card tone-edge",
                card.tone,
                card.className
              )}>
                <CardContent className="p-4 sm:p-6">
                  <div className="flex items-start justify-between gap-2">
                    <p className={cn("text-sm", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>{card.label}</p>
                    <div className="p-2 rounded-full bg-[#6BAF92] text-white hidden sm:block">{card.icon}</div>
                  </div>
                  <p className={cn(
                    "text-lg sm:text-2xl font-bold mt-2",
                    theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"
                  )}>{formatCurrency(card.value)}</p>
                  {card.change !== null && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                      <Badge className={cn(
                        "border-transparent shadow-none",
                        isPositiveChange ? "bg-none bg-[#6BAF92]/20 text-[#3E7A5E] dark:text-[#A8D5BA]" : "bg-none bg-[#EF4444]/20 text-[#B91C1C] dark:text-red-300"
                      )}>
                        {card.change >= 0 ? "+" : ""}{card.change.toFixed(1)}%
                      </Badge>
                      <span className={cn("text-xs", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>vs last cycle</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Financial Health Score */}
      {financialHealth && (
        <Card className={cn(
          "border hover:transition-all duration-200",
          "glass-card glass-hover"
        )}>
          <CardHeader>
            <CardTitle className={cn(
              "flex items-center gap-2",
              theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"
            )}>
              <div className={cn(
                "p-2 rounded-full text-white transition-colors duration-200",
                theme === "light" ? "bg-[#6BAF92]" : "bg-[#6BAF92]"
              )}>
                <Target className="h-4 w-4" />
              </div>
              Financial Health Score
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex-1">
                <FinancialHealthGauge score={financialHealth.score} />
              </div>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-1 sm:ml-8 text-center sm:text-left">
                <div>
                  <p className={cn("text-sm", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Savings Rate</p>
                  <p className={cn("text-lg font-semibold", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>{formatPercentage(financialHealth.savings_rate)}</p>
                </div>
                <div>
                  <p className={cn("text-sm", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Budget Adherence</p>
                  <p className={cn("text-lg font-semibold", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>{formatPercentage(financialHealth.budget_adherence)}</p>
                </div>
                <div>
                  <p className={cn("text-sm", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Income Stability</p>
                  <p className={cn("text-lg font-semibold", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>{formatPercentage(financialHealth.income_stability)}</p>
                </div>
              </div>
            </div>
            {financialHealth.recommendations.length > 0 && (
              <div className="mt-6">
                <p className={cn(
                  "text-sm font-medium mb-2",
                  theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"
                )}>Recommendations:</p>
                <ul className="space-y-1">
                  {financialHealth.recommendations.map((rec, index) => (
                    <li key={index} className={cn(
                      "text-sm flex items-start gap-2",
                      theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"
                    )}>
                      <span className={cn(
                        theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]"
                      )}>•</span>
                      {rec}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Spending Trends */}
      <Card className="card-hover">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <div className="p-2 rounded-full bg-primary text-white">
              <BarChart3 className="h-4 w-4" />
            </div>
            Spending trends (last 6 billing cycles)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <SpendingTrendsChart data={trends} />
        </CardContent>
      </Card>

      {/* Category Breakdown */}
      <Card className="card-hover">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className={cn(
                "p-2 rounded-full text-white transition-colors duration-200",
                theme === "light" ? "bg-[#6BAF92]" : "bg-[#6BAF92]"
              )}>
                <DollarSign className="h-4 w-4" />
              </div>
              Category Breakdown
            </div>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className={cn(
                "px-3 py-1 rounded-md border text-sm",
                "glass-input"
              )}
            >
              <option value="current_cycle">Current cycle</option>
              <option value="last_cycle">Last cycle</option>
              <option value="current_month">Current month</option>
              <option value="last_month">Last month</option>
              <option value="current_year">Current year</option>
            </select>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <CategoryBreakdownChart data={categoryBreakdown} />
        </CardContent>
      </Card>
    </div>
  )
}
