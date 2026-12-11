import { PiggyBank, Repeat, Banknote, Tags } from "lucide-react"
import { IconChip } from "@/components/ui/icon-chip"
import SectionTabs, { type SectionTab } from "@/components/SectionTabs"
import BudgetsTab from "@/components/budgets/BudgetsTab"
import CategoriesTab from "@/components/budgets/CategoriesTab"
import RecurringPage from "@/pages/RecurringPage"
import IncomePage from "@/pages/IncomePage"
import { useTabParam } from "@/hooks/useTabParam"
import { useTheme } from "@/contexts/ThemeContext"
import { cn } from "@/lib/utils"

type BudgetsSectionTab = "budgets" | "bills" | "income" | "categories"

const TABS: SectionTab<BudgetsSectionTab>[] = [
  { id: "budgets", label: "Budgets", icon: PiggyBank },
  { id: "bills", label: "Bills", icon: Repeat },
  { id: "income", label: "Income", icon: Banknote },
  { id: "categories", label: "Categories", icon: Tags },
]

// Everything about planning the month. Each tab loads its own data when it
// opens, so a bill captured on one tab shows on the next.
export default function BudgetsPage() {
  const { theme } = useTheme()
  const [activeTab, setActiveTab] = useTabParam(TABS.map((tab) => tab.id))

  return (
    <div className="space-y-6 px-2 sm:px-4 tone-terracotta">
      <div>
        <h1 className={cn("text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-3", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
          <IconChip icon={PiggyBank} size="lg" />
          Budgets and bills
        </h1>
        <p className={cn("text-sm sm:text-base mt-2", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Plan your month: what comes in, the bills that go out, and limits for the rest.</p>
      </div>
      <SectionTabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} />

      {activeTab === "budgets" && <BudgetsTab />}
      {activeTab === "bills" && <RecurringPage />}
      {activeTab === "income" && <IncomePage />}
      {activeTab === "categories" && <CategoriesTab />}
    </div>
  )
}
