import { useEffect, useState } from "react"
import { Trash2, Wand2 } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FlashMessage } from "@/components/ui/flash-message"
import { useFlashMessage } from "@/hooks/useFlashMessage"
import { categoryRulesApi, type Category, type CategoryRule } from "@/lib/api"
import { useTheme } from "@/contexts/ThemeContext"
import { cn } from "@/lib/utils"

interface CategoryRulesCardProps {
  categories: Category[]
  // Called after rules categorise existing transactions
  onApplied?: () => void
}

// Rules that file transactions by their description, e.g. "checkers" ->
// Groceries. They apply to new transactions added without a category, and
// can be run over existing uncategorised ones.
export default function CategoryRulesCard({ categories, onApplied }: CategoryRulesCardProps) {
  const { theme } = useTheme()
  const mutedText = theme === "light" ? "text-[#6C7A73]" : "text-[#ABA9A2]"
  const strongText = theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"
  const { message, showMessage, showError } = useFlashMessage()

  const [rules, setRules] = useState<CategoryRule[]>([])
  const [pattern, setPattern] = useState("")
  const [categoryID, setCategoryID] = useState("")
  const [isApplying, setIsApplying] = useState(false)

  useEffect(() => {
    loadRules()
  }, [])

  async function loadRules() {
    try {
      const response = await categoryRulesApi.list()
      setRules(response.data || [])
    } catch (error) {
      showError(error, "Could not load your rules")
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    try {
      await categoryRulesApi.create({ pattern: pattern.trim(), category_id: Number(categoryID) })
      setPattern("")
      loadRules()
    } catch (error) {
      showError(error, "Could not save the rule")
    }
  }

  async function handleDelete(rule: CategoryRule) {
    try {
      await categoryRulesApi.delete(rule.id)
      setRules(rules.filter((r) => r.id !== rule.id))
    } catch (error) {
      showError(error, "Could not delete the rule")
    }
  }

  async function handleApply() {
    setIsApplying(true)
    try {
      const response = await categoryRulesApi.apply()
      const categorised = response.data?.categorised || 0
      showMessage("success", categorised === 0 ? "No uncategorised transactions matched your rules" : `Categorised ${categorised} transaction${categorised === 1 ? "" : "s"}`)
      if (categorised > 0) onApplied?.()
    } catch (error) {
      showError(error, "Could not apply your rules")
    } finally {
      setIsApplying(false)
    }
  }

  /* -------------------------------- */
  /* RENDER METHODS */
  /* -------------------------------- */

  function renderRule(rule: CategoryRule) {
    return (
      <li key={rule.id} className="flex items-center justify-between gap-2 py-2 border-b glass-divider last:border-b-0">
        <p className={cn("text-sm min-w-0", strongText)}>
          Contains <span className="font-semibold">"{rule.pattern}"</span>
          <span className={mutedText}> goes to </span>
          <span className="font-semibold">{rule.category?.name || "a deleted category"}</span>
        </p>
        <Button variant="ghost" size="icon" className={cn(mutedText, "hover:text-red-400 flex-shrink-0")} onClick={() => handleDelete(rule)} aria-label={`Delete the rule for ${rule.pattern}`}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </li>
    )
  }

  function render() {
    return (
      <Card className="glass-card border">
        <CardHeader className="pb-2">
          <CardTitle className={cn("text-base flex items-center gap-2", strongText)}>
            <Wand2 className="h-4 w-4 text-[#6BAF92]" />
            Rules
          </CardTitle>
          <p className={cn("text-xs", mutedText)}>
            Transactions added without a category are filed automatically when their description contains the text you choose.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <FlashMessage message={message} />
          <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
            <Input placeholder="When the description contains, e.g. Checkers" value={pattern} onChange={(e) => setPattern(e.target.value)} aria-label="Text to match" maxLength={100} required />
            <select className="glass-input flex h-9 rounded-md border px-3 py-1 text-sm shadow-sm sm:w-48" value={categoryID} onChange={(e) => setCategoryID(e.target.value)} aria-label="Category" required>
              <option value="">File under...</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <Button type="submit" size="sm" className="sm:self-center" disabled={pattern.trim().length < 2 || !categoryID}>Add rule</Button>
          </form>
          {rules.length > 0 ? (
            <>
              <ul>{rules.map(renderRule)}</ul>
              <Button variant="outline" size="sm" onClick={handleApply} disabled={isApplying}>
                {isApplying ? "Applying..." : "Apply to uncategorised transactions"}
              </Button>
            </>
          ) : (
            <p className={cn("text-sm", mutedText)}>No rules yet.</p>
          )}
        </CardContent>
      </Card>
    )
  }

  return render()
}
