import type { LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface SectionTab<T extends string> {
  id: T
  label: string
  icon: LucideIcon
}

interface SectionTabsProps<T extends string> {
  tabs: SectionTab<T>[]
  activeTab: T
  onChange: (tab: T) => void
}

export default function SectionTabs<T extends string>({ tabs, activeTab, onChange }: SectionTabsProps<T>) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist">
      {tabs.map((tab) => (
        <Button
          key={tab.id}
          role="tab"
          aria-selected={activeTab === tab.id}
          // The active tab takes the tone of the page it is on
          variant="outline"
          onClick={() => onChange(tab.id)}
          className={cn("flex items-center gap-2 text-xs sm:text-sm", activeTab === tab.id && "nav-active")}
          size="sm"
        >
          <tab.icon className="h-4 w-4 text-[rgb(var(--tone))]" />
          {tab.label}
        </Button>
      ))}
    </div>
  )
}
