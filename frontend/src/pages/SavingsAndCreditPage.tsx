import { CreditCard, Landmark } from "lucide-react"
import SectionTabs, { type SectionTab } from "@/components/SectionTabs"
import { useTabParam } from "@/hooks/useTabParam"
import SavingsPage from "@/pages/SavingsPage"
import CreditsPage from "@/pages/CreditsPage"

type Tab = "savings" | "credit"

const TABS: SectionTab<Tab>[] = [
  { id: "savings", label: "Savings", icon: Landmark },
  { id: "credit", label: "Credit and loans", icon: CreditCard },
]

export default function SavingsAndCreditPage() {
  const [activeTab, setActiveTab] = useTabParam(TABS.map((tab) => tab.id))

  return (
    <div className="space-y-6 tone-gold">
      <SectionTabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} />
      {activeTab === "savings" ? <SavingsPage /> : <CreditsPage />}
    </div>
  )
}
