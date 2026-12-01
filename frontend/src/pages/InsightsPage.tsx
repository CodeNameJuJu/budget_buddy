import { BarChart3, Bell } from "lucide-react"
import SectionTabs, { type SectionTab } from "@/components/SectionTabs"
import { useTabParam } from "@/hooks/useTabParam"
import AnalyticsPage from "@/pages/AnalyticsPage"
import AlertsPage from "@/pages/AlertsPage"

type Tab = "analytics" | "alerts"

const TABS: SectionTab<Tab>[] = [
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "alerts", label: "Alerts", icon: Bell },
]

export default function InsightsPage() {
  const [activeTab, setActiveTab] = useTabParam(TABS.map((tab) => tab.id))

  return (
    <div className="space-y-6">
      <SectionTabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} />
      {activeTab === "analytics" ? <AnalyticsPage /> : <AlertsPage />}
    </div>
  )
}
