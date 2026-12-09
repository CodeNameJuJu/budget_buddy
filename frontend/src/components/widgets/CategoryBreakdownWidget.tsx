import { useEffect, useState } from "react"
import { Tag, ChevronDown, ChevronUp } from "lucide-react"
import { IconChip } from "@/components/ui/icon-chip"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { dashboardApi } from "@/lib/api"
import { formatCurrency } from "@/lib/utils"
import { useTheme } from "@/contexts/ThemeContext"
import { cn } from "@/lib/utils"

interface CategoryBreakdownWidgetProps {
  accountId: number
  size?: string
}

// As sent by the API: percentage is a decimal string
interface CategoryBreakdownItem {
  category_id: number
  category_name: string
  amount: string
  percentage: string
}

interface CategoryBreakdownResponse {
  breakdown: CategoryBreakdownItem[]
  period: string
}

interface CategoryData {
  name: string
  amount: number
  percentage: number
}

interface CategoryBreakdownData {
  categories: CategoryData[]
  total_spent: number
  period: string
}

const COLORS = ['#6BAF92', '#88B39B', '#D9B44A', '#C97C5D', '#6C7A73', '#B5AD9F', '#E6E0D6', '#38352F']

export default function CategoryBreakdownWidget({ accountId, size }: CategoryBreakdownWidgetProps) {
  const [data, setData] = useState<CategoryBreakdownData | null>(null)
  const [loading, setLoading] = useState(true)
  const [isExpanded, setIsExpanded] = useState(false)
  const { theme } = useTheme()

  useEffect(() => {
    loadData()
  }, [accountId])

  async function loadData() {
    try {
      const response = await dashboardApi.getWidgetData(accountId, "category_breakdown")
      const { breakdown = [], period = "" } = (response.data || {}) as CategoryBreakdownResponse
      const categories = breakdown
        .map((item) => ({ name: item.category_name, amount: parseFloat(item.amount), percentage: parseFloat(item.percentage) }))
        .sort((a, b) => b.amount - a.amount)
      setData({ categories, total_spent: categories.reduce((sum, cat) => sum + cat.amount, 0), period })
    } catch (error) {
      console.error("Failed to load category breakdown widget data", error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <Card className="h-full">
        <CardHeader className="pb-2">
          <CardTitle className={cn("text-sm font-medium flex items-center gap-2", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
            <IconChip icon={Tag} size="sm" />
            Category Breakdown
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="animate-pulse bg-muted h-32 w-full rounded"></div>
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="animate-pulse bg-muted h-4 w-full rounded"></div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!data || !data.categories || data.categories.length === 0) {
    return (
      <Card className="h-full">
        <CardHeader className="pb-2">
          <CardTitle className={cn("text-sm font-medium flex items-center gap-2", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
            <IconChip icon={Tag} size="sm" />
            Category Breakdown
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center text-muted-foreground py-8">
            <Tag className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm mb-2">No category data</p>
            <p className="text-xs">Add transactions to see spending by category</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  const defaultDisplayCount = size === "small" ? 3 : size === "large" ? 8 : 5
  const displayCount = isExpanded ? data.categories.length : defaultDisplayCount
  const categories = data.categories.slice(0, displayCount)
  const hasMore = data.categories.length > defaultDisplayCount

  // Each slice runs from where the previous one ended
  let sliceStart = 0
  const pieStops = data.categories.map((cat, index) => {
    const start = sliceStart
    sliceStart += data.total_spent > 0 ? (cat.amount / data.total_spent) * 100 : 0
    return `${COLORS[index % COLORS.length]} ${start}% ${sliceStart}%`
  })

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-2">
        <CardTitle className={cn("text-sm font-medium flex items-center justify-between", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
          <div className="flex items-center gap-2">
            <IconChip icon={Tag} size="sm" />
            Category Breakdown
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
                  Show All ({data.categories.length})
                </>
              )}
            </Button>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden flex flex-col">
        <div className="space-y-4 flex-1 overflow-auto">
          {/* Simple CSS Pie Chart */}
          <div className="h-32 flex items-center justify-center">
            <div className="relative w-32 h-32 rounded-full" style={{
              background: `conic-gradient(${pieStops.join(', ')})`
            }}>
              <div className={cn(
                "absolute inset-4 rounded-full flex items-center justify-center",
                "glass-strong"
              )}>
                <div className="text-center">
                  <div className="text-xs text-muted-foreground">Total</div>
                  <div className="text-sm font-bold">{formatCurrency(data.total_spent)}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="text-center text-xs text-muted-foreground">{data.period}</div>

          {/* Category List */}
          <div className="space-y-2">
            {categories.map((category, index) => (
              <div key={index} className="flex items-center justify-between gap-3 py-2 border-b last:border-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="w-3 h-3 rounded-full flex-shrink-0"
                    style={{ backgroundColor: COLORS[index % COLORS.length] }}
                  />
                  <span className="text-sm truncate">{category.name}</span>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <Badge variant="outline" className="text-xs">
                    {category.percentage.toFixed(0)}%
                  </Badge>
                  <span className="text-sm font-medium whitespace-nowrap">{formatCurrency(category.amount)}</span>
                </div>
              </div>
            ))}
            
            {!isExpanded && hasMore && (
              <div className="text-center pt-2">
                <p className="text-xs text-muted-foreground">
                  {data.categories.length - defaultDisplayCount} more categories
                </p>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
