import type { LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import type React from "react"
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
    // One row of equal-width tabs on phones, with the icon above the label
    <div
      className="grid gap-2 [grid-template-columns:repeat(var(--tab-count),minmax(0,1fr))] sm:flex sm:flex-wrap"
      style={{ "--tab-count": tabs.length } as React.CSSProperties}
      role="tablist"
    >
      {tabs.map((tab) => (
        <Button
          key={tab.id}
          role="tab"
          aria-selected={activeTab === tab.id}
          // The active tab takes the tone of the page it is on
          variant="outline"
          onClick={() => onChange(tab.id)}
          className={cn("flex h-auto flex-col items-center gap-1 px-1 py-2 text-[11px] sm:h-8 sm:flex-row sm:gap-2 sm:px-3 sm:py-0 sm:text-sm", activeTab === tab.id && "nav-active")}
          size="sm"
        >
          <tab.icon className="h-4 w-4 text-[rgb(var(--tone))]" />
          {tab.label}
        </Button>
      ))}
    </div>
  )
}
