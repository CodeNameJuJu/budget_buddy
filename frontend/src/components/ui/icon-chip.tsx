import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

const sizes = {
  sm: { box: "h-7 w-7 rounded-lg", icon: "h-4 w-4" },
  md: { box: "h-9 w-9", icon: "h-5 w-5" },
  lg: { box: "h-10 w-10 lg:h-11 lg:w-11", icon: "h-5 w-5 lg:h-6 lg:w-6" },
}

interface IconChipProps {
  icon: LucideIcon
  // A tone-* class from index.css; leave it out to use the surrounding tone
  tone?: string
  size?: keyof typeof sizes
  className?: string
}

// An icon in a tinted square, coloured by its section's tone
export function IconChip({ icon: Icon, tone, size = "md", className }: IconChipProps) {
  return (
    <span className={cn("icon-chip", sizes[size].box, tone, className)} aria-hidden="true">
      <Icon className={sizes[size].icon} />
    </span>
  )
}
