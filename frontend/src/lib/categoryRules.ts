import type { CategoryRule } from "./api"

// The category a rule files this description under, or undefined. Mirrors
// MatchCategoryRule in core/db/db_category_rules.go: the longest matching
// pattern wins, and only categories of the transaction's type count.
export function matchCategoryRule(rules: CategoryRule[], description: string, type: "income" | "expense"): number | undefined {
  return findMatchingRule(rules, description, type)?.category_id
}

// The rule that files this description, or undefined
export function findMatchingRule(rules: CategoryRule[], description: string, type: "income" | "expense"): CategoryRule | undefined {
  const text = description.toLowerCase()
  if (!text) return undefined
  const sorted = [...rules].sort((a, b) => b.pattern.length - a.pattern.length)
  return sorted.find((rule) => {
    const pattern = rule.pattern.trim().toLowerCase()
    return rule.category?.type === type && pattern && text.includes(pattern)
  })
}

// Words banks put around the shop's name, which make poor rules
const STATEMENT_WORDS = new Set([
  "pos", "purchase", "card", "debit", "order", "payment", "paid", "pmt", "fnb", "app", "to", "from", "the", "and",
  "int", "eft", "online", "banking", "ref", "reference", "trf", "transfer", "cash", "withdrawal", "atm", "crd", "sa", "pty", "ltd",
])

// A short pattern for a rule from a description, such as "woolworths" from
// "POS PURCHASE WOOLWORTHS 1234": the first word that names the shop
export function suggestRulePattern(description: string): string {
  const words = description.toLowerCase().split(/[^a-z\u00C0-\u024F&']+/).filter((word) => word.length >= 3 && !STATEMENT_WORDS.has(word))
  return words[0] || ""
}
