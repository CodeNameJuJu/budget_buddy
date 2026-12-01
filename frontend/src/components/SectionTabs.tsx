import type { LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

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
          variant={activeTab === tab.id ? "default" : "outline"}
          onClick={() => onChange(tab.id)}
          className="flex items-center gap-2 text-xs sm:text-sm"
          size="sm"
        >
          <tab.icon className="h-4 w-4" />
          {tab.label}
        </Button>
      ))}
    </div>
  )
}
