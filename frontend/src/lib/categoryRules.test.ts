import { describe, expect, it } from "vitest"
import { findMatchingRule, matchCategoryRule, suggestRulePattern } from "./categoryRules"
import type { Category, CategoryRule } from "./api"

const category = (id: number, type: "income" | "expense"): Category => ({ id, account_id: 1, name: `Category ${id}`, type, created_date: "" })
const rule = (id: number, pattern: string, categoryId: number, type: "income" | "expense" = "expense"): CategoryRule =>
  ({ id, pattern, category_id: categoryId, category: category(categoryId, type) })

describe("matchCategoryRule", () => {
  const rules = [rule(1, "checkers", 10), rule(2, "checkers liquor", 11), rule(3, "refund", 12, "income")]

  it("ignores case and lets the longest pattern win", () => {
    expect(matchCategoryRule(rules, "CHECKERS HYPER", "expense")).toBe(10)
    expect(matchCategoryRule(rules, "Checkers Liquor Shop", "expense")).toBe(11)
  })

  it("only uses rules for categories of the transaction's type", () => {
    expect(matchCategoryRule(rules, "Refund from Takealot", "expense")).toBeUndefined()
    expect(findMatchingRule(rules, "Refund from Takealot", "income")?.id).toBe(3)
  })

  it("matches nothing for an empty description", () => {
    expect(matchCategoryRule(rules, "", "expense")).toBeUndefined()
  })
})

describe("suggestRulePattern", () => {
  it.each([
    ["POS PURCHASE WOOLWORTHS 1234", "woolworths"],
    ["Checkers Hyper", "checkers"],
    ["FNB APP PAYMENT TO Plumber Joe", "plumber"],
    ["1234 5678", ""],
  ])("%s gives %s", (description, pattern) => {
    expect(suggestRulePattern(description)).toBe(pattern)
  })
})
