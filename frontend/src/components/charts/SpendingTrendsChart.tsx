import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { useState } from 'react'
import { formatCompactCurrency, formatCurrency } from '@/lib/utils'
import { useTheme } from '@/contexts/ThemeContext'
import { useIsMobile } from '@/hooks/useIsMobile'
import { cn } from '@/lib/utils'

interface SpendingTrend {
  month: string
  income: string
  expenses: string
  savings: string
  budget_used: string
}

interface SpendingTrendsChartProps {
  data: SpendingTrend[]
}

type SeriesKey = 'income' | 'expenses' | 'savings' | 'budgetUsed'

const SERIES: { key: SeriesKey; name: string; color: string; axis: 'currency' | 'percentage' }[] = [
  { key: 'income', name: 'Income', color: '#6BAF92', axis: 'currency' },
  { key: 'expenses', name: 'Expenses', color: '#EF4444', axis: 'currency' },
  { key: 'savings', name: 'Savings', color: '#88B39B', axis: 'currency' },
  { key: 'budgetUsed', name: 'Budget Used', color: '#D9B44A', axis: 'percentage' },
]

// Four lines on two scales are unreadable at phone width, so mobile starts
// with income against expenses and lets the user toggle the rest
const MOBILE_DEFAULT_SERIES: SeriesKey[] = ['income', 'expenses']

export default function SpendingTrendsChart({ data }: SpendingTrendsChartProps) {
  const { theme } = useTheme()
  const isMobile = useIsMobile()
  const [mobileSeries, setMobileSeries] = useState<SeriesKey[]>(MOBILE_DEFAULT_SERIES)
  const axisColor = theme === "light" ? "#6C7A73" : "#B5AD9F"
  const visibleSeries = isMobile ? SERIES.filter(series => mobileSeries.includes(series.key)) : SERIES
  const showPercentageAxis = !isMobile

  function toggleSeries(key: SeriesKey) {
    setMobileSeries(current => {
      if (!current.includes(key)) return [...current, key]
      return current.length > 1 ? current.filter(k => k !== key) : current
    })
  }

  // Transform data for Recharts
  const chartData = data.map(item => ({
    month: new Date(item.month + '-01').toLocaleDateString('en-US', { month: 'short' }),
    income: parseFloat(item.income),
    expenses: parseFloat(item.expenses),
    savings: parseFloat(item.savings),
    budgetUsed: parseFloat(item.budget_used)
  }))

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-card border border-border rounded-lg p-3 shadow-lg">
          <p className="font-medium mb-2">{label}</p>
          {payload.map((entry: any, index: number) => (
            <p key={index} className="text-sm" style={{ color: entry.color }}>
              {entry.name}: {entry.name === 'Budget Used' 
                ? `${entry.value.toFixed(1)}%`
                : formatCurrency(entry.value)
              }
            </p>
          ))}
        </div>
      )
    }
    return null
  }

  return (
    <div className="w-full">
      {isMobile && (
        <div className="mb-3 flex flex-wrap gap-2">
          {SERIES.map(series => {
            const active = mobileSeries.includes(series.key)
            return (
              <button
                key={series.key}
                type="button"
                onClick={() => toggleSeries(series.key)}
                aria-pressed={active}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-opacity",
                  active ? "border-border" : "border-transparent opacity-50"
                )}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: series.color }} />
                {series.name}
              </button>
            )
          })}
        </div>
      )}
      <div className={isMobile ? "h-64" : "h-80"}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={isMobile ? { top: 5, right: 8, left: 0, bottom: 0 } : { top: 5, right: 30, left: 20, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={theme === "light" ? "#E6E0D6" : "#38352F"} />
            <XAxis
              dataKey="month"
              stroke={axisColor}
              tick={{ fill: axisColor, fontSize: isMobile ? 11 : undefined }}
            />
            <YAxis
              yAxisId="currency"
              width={isMobile ? 48 : 60}
              stroke={axisColor}
              tick={{ fill: axisColor, fontSize: isMobile ? 11 : undefined }}
              tickFormatter={formatCompactCurrency}
            />
            <YAxis
              yAxisId="percentage"
              orientation="right"
              hide={!showPercentageAxis}
              domain={[0, (dataMax: number) => Math.max(100, Math.ceil(dataMax))]}
              stroke={axisColor}
              tick={{ fill: axisColor }}
              tickFormatter={(value) => `${value}%`}
            />
            <Tooltip content={<CustomTooltip />} />
            {!isMobile && (
              <Legend
                wrapperStyle={{ paddingTop: '20px' }}
                iconType="circle"
              />
            )}
            {visibleSeries.map(series => (
              <Line
                key={series.key}
                yAxisId={series.axis}
                type="monotone"
                dataKey={series.key}
                stroke={series.color}
                strokeWidth={2}
                strokeDasharray={series.axis === 'percentage' ? '5 5' : undefined}
                dot={{ fill: series.color, r: isMobile ? 3 : 4 }}
                activeDot={{ r: isMobile ? 5 : 6 }}
                name={series.name}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
