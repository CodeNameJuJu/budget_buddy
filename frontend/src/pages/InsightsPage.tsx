import { BarChart3, History } from "lucide-react"
import SectionTabs, { type SectionTab } from "@/components/SectionTabs"
import { useTabParam } from "@/hooks/useTabParam"
import AnalyticsPage from "@/pages/AnalyticsPage"
import HistoryPage from "@/pages/HistoryPage"

type Tab = "analytics" | "history"

const TABS: SectionTab<Tab>[] = [
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "history", label: "History", icon: History },
]

// Spending trends and the category breakdown, plus past pay months. Alerts are
// in the bell in the header.
export default function InsightsPage() {
  const [activeTab, setActiveTab] = useTabParam(TABS.map((tab) => tab.id))

  return (
    <div className="space-y-6 tone-plum">
      <SectionTabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} />
      {activeTab === "analytics" ? <AnalyticsPage /> : <HistoryPage />}
    </div>
  )
}
