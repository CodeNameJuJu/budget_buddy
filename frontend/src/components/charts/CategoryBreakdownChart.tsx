import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from 'recharts'
import { formatCurrency, formatPercentage } from '@/lib/utils'
import { useIsMobile } from '@/hooks/useIsMobile'

interface CategoryBreakdown {
  category_id: number
  category_name: string
  amount: string
  percentage: string
  transaction_count: number
}

interface CategoryBreakdownChartProps {
  data: CategoryBreakdown[]
}

const COLORS = [
  '#6BAF92', // Primary Green
  '#88B39B', // Light Green
  '#D9B44A', // Accent Gold
  '#C97C5D', // Warning
  '#6C7A73', // Muted
  '#B5AD9F', // Dark Muted
  '#E6E0D6', // Border
  '#38352F', // Dark Border
]

export default function CategoryBreakdownChart({ data }: CategoryBreakdownChartProps) {
  const isMobile = useIsMobile()

  // Transform data for Recharts and sort by amount descending
  const chartData = data
    .map(item => ({
      name: item.category_name,
      value: parseFloat(item.amount),
      percentage: parseFloat(item.percentage),
      transactions: item.transaction_count
    }))
    .sort((a, b) => b.value - a.value)

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload
      return (
        <div className="bg-card border border-border rounded-lg p-3 shadow-lg">
          <p className="font-medium mb-1">{data.name}</p>
          <p className="text-sm text-muted-foreground">
            Amount: {formatCurrency(data.value)}
          </p>
          <p className="text-sm text-muted-foreground">
            Percentage: {formatPercentage(data.percentage)}
          </p>
          <p className="text-sm text-muted-foreground">
            Transactions: {data.transactions}
          </p>
        </div>
      )
    }
    return null
  }

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-80 text-muted-foreground">
        No category data available
      </div>
    )
  }

  // Angled axis labels do not fit on a phone, so mobile gets a ranked list
  // with bars scaled to the largest category
  if (isMobile) {
    const largest = chartData[0].value
    return (
      <ol className="space-y-4">
        {chartData.map((item, index) => (
          <li key={item.name}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="min-w-0 truncate text-sm font-medium">
                <span className="mr-2 text-muted-foreground">{index + 1}.</span>
                {item.name}
              </p>
              <p className="shrink-0 text-sm font-semibold">{formatCurrency(item.value)}</p>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-[#6BAF92]"
                style={{ width: `${largest > 0 ? (item.value / largest) * 100 : 0}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatPercentage(item.percentage)} of spending · {item.transactions} {item.transactions === 1 ? 'transaction' : 'transactions'}
            </p>
          </li>
        ))}
      </ol>
    )
  }

  // Calculate height based on number of categories
  const chartHeight = Math.max(300, data.length * 50 + 100)

  return (
    <div className="w-full">
      <ResponsiveContainer width="100%" height={chartHeight}>
        <BarChart
          data={chartData}
          margin={{ top: 5, right: 30, left: 20, bottom: 60 }}
        >
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis
            dataKey="name"
            angle={-45}
            textAnchor="end"
            height={80}
            tick={{ fontSize: 12 }}
          />
          <YAxis tickFormatter={(value) => formatCurrency(value)} />
          <Tooltip content={<CustomTooltip />} />
          <Bar dataKey="value" fill="#6BAF92" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
