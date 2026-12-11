import type { CategoryRule } from "./api"

// The category a rule files this description under, or undefined. Mirrors
// MatchCategoryRule in core/db/db_category_rules.go: the longest matching
// pattern wins, and only categories of the transaction's type count.
export function matchCategoryRule(rules: CategoryRule[], description: string, type: "income" | "expense"): number | undefined {
  const text = description.toLowerCase()
  if (!text) return undefined
  const sorted = [...rules].sort((a, b) => b.pattern.length - a.pattern.length)
  for (const rule of sorted) {
    const pattern = rule.pattern.trim().toLowerCase()
    if (rule.category?.type === type && pattern && text.includes(pattern)) return rule.category_id
  }
  return undefined
}
