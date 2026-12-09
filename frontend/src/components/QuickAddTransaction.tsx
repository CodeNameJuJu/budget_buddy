import { useState, useEffect } from "react"
import { Plus, Sparkles, ChevronDown, ChevronUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { transactionsApi, type Transaction } from "@/lib/api"
import { formatCurrency, todayLocal } from "@/lib/utils"
import { useTheme } from "@/contexts/ThemeContext"
import { cn } from "@/lib/utils"

interface QuickAddTransactionProps {
  onTransactionAdded: (transaction: Transaction) => void
}

export default function QuickAddTransaction({ onTransactionAdded }: QuickAddTransactionProps) {
  const { theme } = useTheme()
  const [isOpen, setIsOpen] = useState(false)
  const [amount, setAmount] = useState("")
  const [description, setDescription] = useState("")
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [notes, setNotes] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [suggestedCategory, setSuggestedCategory] = useState<any>(null)

  // Removed smart categorization for now

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!amount || !description) return

    setIsSubmitting(true)
    setErrorMessage(null)
    try {
      // A leading minus marks an expense; the amount itself is always sent as a
      // positive number
      const response = await transactionsApi.create({
        amount: amount.replace(/^-/, ""),
        description,
        date: todayLocal(),
        notes: notes || undefined,
        type: amount.startsWith('-') ? 'expense' : 'income',
      })

      onTransactionAdded(response.data)
      
      // Reset form
      setAmount("")
      setDescription("")
      setNotes("")
      setSuggestedCategory(null)
      setShowAdvanced(false)
      setIsOpen(false)
    } catch (error) {
      setErrorMessage(error instanceof Error && error.message ? error.message : "Could not save the transaction")
    } finally {
      setIsSubmitting(false)
    }
  }

  const getTransactionType = () => {
    const num = parseFloat(amount)
    if (isNaN(num)) return "expense"
    return num >= 0 ? "income" : "expense"
  }

  if (!isOpen) {
    return (
      <Button
        onClick={() => setIsOpen(true)}
        className="w-fit max-w-xs"
        size="lg"
      >
        <Plus className="h-4 w-4 mr-2" />
        Quick Add Transaction
      </Button>
    )
  }

  return (
    <Card className={cn("border-2 border-dashed", "glass-card border-[#D9B44A]/50 dark:border-[#C9A24A]/50")}>
      <CardContent className="p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Sparkles className={cn("h-4 w-4", theme === "light" ? "text-[#D9B44A]" : "text-[#C9A24A]")} />
              <h3 className={cn("font-semibold", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>Quick Add Transaction</h3>
              {suggestedCategory && (
                <Badge variant="secondary" className={cn("text-xs", theme === "light" ? "bg-[#6BAF92]/20 text-[#4A7A60] border-[#6BAF92]/50" : "bg-[#88B39B]/20 text-[#88B39B] border-[#88B39B]/50")}>
                  Auto-categorized as {suggestedCategory.category}
                </Badge>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsOpen(false)}
            >
              Cancel
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Amount</label>
              <Input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="text-lg font-semibold"
                autoFocus
                required
              />
            </div>
            <div className="space-y-2">
              <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Description</label>
              <Input
                placeholder="e.g. Grocery shopping at Woolworths"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className={cn(theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}
            >
              {showAdvanced ? (
                <ChevronUp className="h-4 w-4 mr-1" />
              ) : (
                <ChevronDown className="h-4 w-4 mr-1" />
              )}
              {showAdvanced ? "Hide" : "Show"} options
            </Button>
            
            {amount && (
              <Badge variant={getTransactionType() === "income" ? "default" : "destructive"} className="text-xs">
                {getTransactionType() === "income" ? "Income" : "Expense"}
              </Badge>
            )}
          </div>

          {showAdvanced && (
            <div className="space-y-4 pt-4 border-t">
              <div className="space-y-2">
                <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Notes (optional)</label>
                <Input
                  placeholder="Additional notes..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="flex gap-2 pt-4">
            <Button 
              type="submit" 
              disabled={!amount || !description || isSubmitting}
              className="flex-1 sm:flex-none"
            >
              {isSubmitting ? "Adding..." : "Add Transaction"}
            </Button>
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => setIsOpen(false)}
            >
              Cancel
            </Button>
          </div>
          {errorMessage && <p role="alert" className="text-sm text-red-400">{errorMessage}</p>}
        </form>
      </CardContent>
    </Card>
  )
}
