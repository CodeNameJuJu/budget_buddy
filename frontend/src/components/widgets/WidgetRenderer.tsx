import { lazy, Suspense } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { AlertCircle } from "lucide-react"
import { cn } from "@/lib/utils"

// Local Widget interface to match dashboard
interface Widget {
  id: string
  type: string
  title: string
  size: string
  position?: { x: number; y: number; w: number; h: number }
  is_visible: boolean
  updated_at: string
}

// Lazy load widget components to improve performance
const BalanceWidget = lazy(() => import("./BalanceWidget"))
const RecentTransactionsWidget = lazy(() => import("./RecentTransactionsWidget"))
const BudgetProgressWidget = lazy(() => import("./BudgetProgressWidget"))
const SpendingTrendsWidget = lazy(() => import("./SpendingTrendsWidget"))
const SavingsWithdrawalsWidget = lazy(() => import("./SavingsWithdrawalsWidget"))
const AccountSummaryWidget = lazy(() => import("./AccountSummaryWidget"))
const CategoryBreakdownWidget = lazy(() => import("./CategoryBreakdownWidget"))
const MonthlyComparisonWidget = lazy(() => import("./MonthlyComparisonWidget"))
const UpcomingBillsWidget = lazy(() => import("./UpcomingBillsWidget"))
const SavingsSummaryWidget = lazy(() => import("./SavingsSummaryWidget"))
const FinancialHealthWidget = lazy(() => import("./FinancialHealthWidget"))

// Each widget takes the tone of the section its data comes from, so the
// dashboard isn't one colour
const widgetTones: Record<string, string> = {
  balance: "tone-green",
  account_summary: "tone-green",
  financial_health: "tone-green",
  budget_progress: "tone-terracotta",
  upcoming_bills: "tone-terracotta",
  recent_transactions: "tone-sky",
  savings_summary: "tone-gold",
  savings_withdrawals: "tone-gold",
  spending_trends: "tone-plum",
  category_breakdown: "tone-plum",
  monthly_comparison: "tone-plum",
}

// Placeholder for widgets not yet implemented
const PlaceholderWidget = ({ widgetType }: { widgetType: string }) => (
  <Card>
    <CardHeader className="pb-2">
      <CardTitle className="text-sm font-medium flex items-center gap-2">
        <AlertCircle className="h-4 w-4" />
        {widgetType.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
      </CardTitle>
    </CardHeader>
    <CardContent>
      <div className="text-center text-muted-foreground py-8">
        <AlertCircle className="h-8 w-8 mx-auto mb-2" />
        <p className="text-sm">Widget coming soon</p>
      </div>
    </CardContent>
  </Card>
)

interface WidgetRendererProps {
  widget: Widget
  accountId: number
}

export default function WidgetRenderer({ widget, accountId }: WidgetRendererProps) {
  const renderWidget = () => {
    switch (widget.type) {
      
      
      case "balance":
        return (
          <Suspense fallback={<WidgetSkeleton title="Account Balance" />}>
            <BalanceWidget accountId={accountId} />
          </Suspense>
        )
      
      case "recent_transactions":
        return (
          <Suspense fallback={<WidgetSkeleton title="Recent Transactions" />}>
            <RecentTransactionsWidget accountId={accountId} size={widget.size} />
          </Suspense>
        )
      
      case "budget_progress":
        return (
          <Suspense fallback={<WidgetSkeleton title="Budget Progress" />}>
            <BudgetProgressWidget accountId={accountId} size={widget.size} />
          </Suspense>
        )
      
      
      case "spending_trends":
        return (
          <Suspense fallback={<WidgetSkeleton title="Spending Trends" />}>
            <SpendingTrendsWidget accountId={accountId} size={widget.size} />
          </Suspense>
        )
      
      case "savings_withdrawals":
        return (
          <Suspense fallback={<WidgetSkeleton title="Savings Withdrawals" />}>
            <SavingsWithdrawalsWidget accountId={accountId} size={widget.size} />
          </Suspense>
        )

      case "account_summary":
        return (
          <Suspense fallback={<WidgetSkeleton title="Account Summary" />}>
            <AccountSummaryWidget accountId={accountId} size={widget.size} />
          </Suspense>
        )

      case "category_breakdown":
        return (
          <Suspense fallback={<WidgetSkeleton title="Category Breakdown" />}>
            <CategoryBreakdownWidget accountId={accountId} size={widget.size} />
          </Suspense>
        )

      case "monthly_comparison":
        return (
          <Suspense fallback={<WidgetSkeleton title="Monthly Comparison" />}>
            <MonthlyComparisonWidget accountId={accountId} size={widget.size} />
          </Suspense>
        )

      case "upcoming_bills":
        return (
          <Suspense fallback={<WidgetSkeleton title="Upcoming Bills" />}>
            <UpcomingBillsWidget accountId={accountId} size={widget.size} />
          </Suspense>
        )


      case "savings_summary":
        return (
          <Suspense fallback={<WidgetSkeleton title="Savings Summary" />}>
            <SavingsSummaryWidget accountId={accountId} size={widget.size} />
          </Suspense>
        )

      case "financial_health":
        return (
          <Suspense fallback={<WidgetSkeleton title="Financial Health" />}>
            <FinancialHealthWidget accountId={accountId} size={widget.size} />
          </Suspense>
        )

      default:
        return <PlaceholderWidget widgetType={widget.type} />
    }
  }

  return (
    <div className={cn("transition-all duration-200 h-full tone-wash", widgetTones[widget.type])}>
      {renderWidget()}
    </div>
  )
}

// Skeleton loading component
function WidgetSkeleton({ title }: { title: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">
          <div className="animate-pulse bg-muted h-4 w-24 rounded"></div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          <div className="animate-pulse bg-muted h-8 w-32 rounded"></div>
          <div className="animate-pulse bg-muted h-4 w-20 rounded"></div>
          <div className="animate-pulse bg-muted h-4 w-16 rounded"></div>
        </div>
      </CardContent>
    </Card>
  )
}
