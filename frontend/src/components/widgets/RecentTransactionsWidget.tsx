import { useEffect, useState } from "react"
import { ArrowLeftRight, Calendar, Tag, ChevronDown, ChevronUp } from "lucide-react"
import { IconChip } from "@/components/ui/icon-chip"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { dashboardApi } from "@/lib/api"
import { formatCurrency, formatDate } from "@/lib/utils"
import { useTheme } from "@/contexts/ThemeContext"
import { useTransactionSheet } from "@/contexts/TransactionSheetContext"
import { cn } from "@/lib/utils"

interface RecentTransactionsWidgetProps {
  accountId: number
  size?: string
}

interface Transaction {
  id: number
  description?: string
  category?: { name: string }
  amount: string
  type: "income" | "expense"
  date: string
  tags?: string[]
  account_type?: "checking" | "savings"
}

interface RecentTransactionsData {
  transactions: Transaction[]
  count: number
}

export default function RecentTransactionsWidget({ accountId, size }: RecentTransactionsWidgetProps) {
  const [data, setData] = useState<RecentTransactionsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [isExpanded, setIsExpanded] = useState(false)
  const { theme } = useTheme()
  const { openAdd } = useTransactionSheet()

  useEffect(() => {
    loadData()
  }, [accountId])

  async function loadData() {
    try {
      const response = await dashboardApi.getWidgetData(accountId, "recent_transactions")
      setData(response.data)
    } catch (error) {
      console.error("Failed to load recent transactions widget data", error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <Card className="h-full">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <IconChip icon={ArrowLeftRight} size="sm" />
            Recent Transactions
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="animate-pulse bg-muted h-4 w-20 rounded"></div>
                  <div className="animate-pulse bg-muted h-4 w-12 rounded"></div>
                </div>
                <div className="animate-pulse bg-muted h-2 w-full rounded"></div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!data || !data.transactions || data.transactions.length === 0) {
    return (
      <Card className="h-full">
        <CardHeader className="pb-2">
          <CardTitle className={cn("text-sm font-medium flex items-center gap-2", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
            <IconChip icon={ArrowLeftRight} size="sm" />
            Recent Transactions
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className={cn("text-center py-8", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
            <ArrowLeftRight className={cn("h-8 w-8 mx-auto mb-2 opacity-50", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")} />
            <p className="text-sm mb-2">No transactions yet</p>
            <p className="text-xs mb-3">Record what you spend and it shows up here</p>
            <Button size="sm" onClick={() => openAdd()}>Add a transaction</Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  const defaultDisplayCount = size === "small" ? 2 : size === "large" ? 6 : 4
  const displayCount = isExpanded ? data.transactions.length : defaultDisplayCount
  const transactions = data.transactions.slice(0, displayCount)
  const hasMore = data.count > defaultDisplayCount

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-2">
        <CardTitle className={cn("text-sm font-medium flex items-center justify-between", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
          <div className="flex items-center gap-2">
            <IconChip icon={ArrowLeftRight} size="sm" />
            Recent Transactions
          </div>
          {hasMore && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded(!isExpanded)}
              className="h-6 px-2 text-xs"
            >
              {isExpanded ? (
                <>
                  <ChevronUp className="h-3 w-3 mr-1" />
                  Show Less
                </>
              ) : (
                <>
                  <ChevronDown className="h-3 w-3 mr-1" />
                  Show All ({data.count})
                </>
              )}
            </Button>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden flex flex-col">
        <div className="space-y-2 flex-1 overflow-auto">
          {transactions.map((t) => (
            // The sign and colour of the amount already say income or expense
            <div key={t.id} className="flex items-center justify-between gap-3 py-2 border-b last:border-0">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium truncate">
                    {t.description || t.category?.name || "Transaction"}
                  </p>
                  {t.account_type === "savings" && (
                    <Badge className={cn(
                      "bg-none text-[10px] px-1.5 py-0 border flex-shrink-0",
                      theme === "light"
                        ? "text-[#3E7A5E] border-[#6BAF92]/50 bg-[#6BAF92]/20"
                        : "text-[#A8D5BA] border-[#6BAF92]/50 bg-[#6BAF92]/20"
                    )}>
                      Savings
                    </Badge>
                  )}
                </div>
                <p className={cn("text-xs truncate mt-0.5", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
                  {[formatDate(t.date), t.category?.name].filter(Boolean).join(" · ")}
                </p>
              </div>
              <span className={cn(
                "text-sm font-semibold whitespace-nowrap flex-shrink-0",
                t.type === "income"
                  ? (theme === "light" ? "text-[#3E7A5E]" : "text-[#A8D5BA]")
                  : "text-red-500 dark:text-red-400"
              )}>
                {t.type === "income" ? "+" : "-"}{formatCurrency(t.amount)}
              </span>
            </div>
          ))}
          
          {!isExpanded && hasMore && (
            <div className="text-center pt-2">
              <p className={cn("text-xs", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
                {data.count - defaultDisplayCount} more transactions
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
