import { useState, useEffect } from "react"
import ScrollIntoViewAnchor from "@/components/ScrollIntoViewAnchor"
import { FlashMessage } from "@/components/ui/flash-message"
import { IconChip } from "@/components/ui/icon-chip"
import { useFlashMessage } from "@/hooks/useFlashMessage"
import {
  Plus,
  Trash2,
  PiggyBank,
  Target,
  TrendingUp,
  Check,
  Landmark,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  Pencil,
  Edit2,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { savingsApi, transactionsApi, type SavingsSummary, type SavingsPot, type SavingsAllocation, type Account, type ForecastResponse, type Transaction } from "@/lib/api"
import { useAccount } from "@/contexts/AccountContext"
import { formatCurrency } from "@/lib/utils"
import { useTheme } from "@/contexts/ThemeContext"
import { cn, toneStyle } from "@/lib/utils"

const COLOUR_OPTIONS = [
  { label: "Green", value: "#6BAF92" },
  { label: "Sage", value: "#88B39B" },
  { label: "Gold", value: "#D9B44A" },
  { label: "Terracotta", value: "#C97C5D" },
  { label: "Dusk blue", value: "#5E93B5" },
  { label: "Plum", value: "#9C6FA0" },
  { label: "Sand", value: "#B5AD9F" },
  { label: "Slate", value: "#6C7A73" },
]

export default function SavingsPage() {
  const { message, showError } = useFlashMessage()
  const { theme } = useTheme()
  const { accountId } = useAccount()
  const [summary, setSummary] = useState<SavingsSummary | null>(null)
  const [allocations, setAllocations] = useState<SavingsAllocation[]>([])
  const [forecast, setForecast] = useState<ForecastResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [showForecast, setShowForecast] = useState(false)

  // Balance editing
  const [editingBalance, setEditingBalance] = useState(false)
  const [balanceInput, setBalanceInput] = useState("")

  // New pot form
  const [showPotForm, setShowPotForm] = useState(false)
  const [editingPot, setEditingPot] = useState<SavingsPot | null>(null)
  const [potForm, setPotForm] = useState({
    name: "",
    icon: "",
    colour: "#6BAF92",
    target: "",
    target_date: "",
    contribution: "",
    contribution_period: "monthly",
  })

  // Allocation form — tracked per pot
  const [allocatingPotID, setAllocatingPotID] = useState<number | null>(null)
  const [allocForm, setAllocForm] = useState({
    amount: "",
    notes: "",
    isWithdrawal: false,
  })

  // Allocation history view
  const [viewingPotID, setViewingPotID] = useState<number | null>(null)

  // Transactions view
  const [viewingTransactionsPotID, setViewingTransactionsPotID] = useState<number | null>(null)
  const [potTransactions, setPotTransactions] = useState<Transaction[]>([])
  const [loadingTransactions, setLoadingTransactions] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [itemToDelete, setItemToDelete] = useState<{ type: 'pot' | 'allocation', id: number } | null>(null)


  useEffect(() => {
    if (accountId) {
      loadData()
    }
  }, [accountId])


  // Only the first load shows the loading state, so reloading after a change
  // keeps the page on screen instead of jumping back to the top
  async function loadData() {
    if (!accountId) return
    
    try {
      const [summaryRes, allocRes, forecastRes] = await Promise.all([
        savingsApi.summary(accountId),
        savingsApi.listAllocations(accountId),
        savingsApi.forecast(accountId),
      ])
      setSummary(summaryRes.data)
      setAllocations(allocRes.data || [])
      setForecast(forecastRes.data)
      if (summaryRes.data.savings_balance) {
        setBalanceInput(summaryRes.data.savings_balance)
      }
    } catch (error) {
      showError(error, "Could not load savings data")
    } finally {
      setLoading(false)
    }
  }

  async function handleSaveBalance() {
    if (!accountId) return
    
    try {
      await savingsApi.updateBalance(accountId, balanceInput)
      setEditingBalance(false)
      loadData()
    } catch (error) {
      showError(error, "Could not update balance")
    }
  }

  async function handleCreatePot(e: React.FormEvent) {
    e.preventDefault()
    if (!accountId) return
    
    if (editingPot) {
      await handleEditPotSubmit(e)
      return
    }
    
    try {
      await savingsApi.createPot({
        account_id: accountId,
        name: potForm.name,
        icon: potForm.icon || undefined,
        colour: potForm.colour || undefined,
        target: potForm.target || undefined,
        target_date: potForm.target_date || undefined,
        contribution: potForm.contribution || undefined,
        contribution_period: potForm.contribution ? potForm.contribution_period : undefined,
      })
      setPotForm({ name: "", icon: "", colour: "#6BAF92", target: "", target_date: "", contribution: "", contribution_period: "monthly" })
      setShowPotForm(false)
      loadData()
    } catch (error) {
      showError(error, "Could not create savings pot")
    }
  }

  function handleDeletePotClick(id: number) {
    setItemToDelete({ type: 'pot', id })
    setDeleteDialogOpen(true)
  }

  async function handleDeletePotConfirm() {
    if (!itemToDelete || itemToDelete.type !== 'pot') return
    try {
      await savingsApi.deletePot(itemToDelete.id)
      loadData()
    } catch (error) {
      showError(error, "Could not delete savings pot")
    }
  }

  function handleEditPotClick(pot: SavingsPot) {
    setEditingPot(pot)
    setPotForm({
      name: pot.name,
      icon: pot.icon || "",
      colour: pot.colour || "#6BAF92",
      target: pot.target || "",
      target_date: pot.target_date ? pot.target_date.split("T")[0] : "",
      contribution: pot.contribution || "",
      contribution_period: pot.contribution_period || "monthly",
    })
    setShowPotForm(true)
  }

  async function handleEditPotSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!accountId || !editingPot) return
    
    try {
      await savingsApi.updatePot(editingPot.id, {
        name: potForm.name,
        icon: potForm.icon || undefined,
        colour: potForm.colour || undefined,
        // Empty fields are sent as "" so clearing them is saved
        target: potForm.target,
        target_date: potForm.target_date,
        contribution: potForm.contribution,
        contribution_period: potForm.contribution ? potForm.contribution_period : "",
      })
      setEditingPot(null)
      setPotForm({ name: "", icon: "", colour: "#6BAF92", target: "", target_date: "", contribution: "", contribution_period: "monthly" })
      setShowPotForm(false)
      loadData()
    } catch (error) {
      showError(error, "Could not update savings pot")
    }
  }

  async function handleCreateAllocation(e: React.FormEvent) {
    e.preventDefault()
    if (!allocatingPotID) return
    try {
      const amount = allocForm.isWithdrawal
        ? `-${allocForm.amount}`
        : allocForm.amount
      await savingsApi.createAllocation({
        account_id: accountId!,
        savings_pot_id: allocatingPotID,
        amount,
        notes: allocForm.notes || undefined,
      })
      setAllocForm({ amount: "", notes: "", isWithdrawal: false })
      setAllocatingPotID(null)
      loadData()
    } catch (error) {
      showError(error, "Could not create allocation")
    }
  }

  function handleDeleteAllocationClick(id: number) {
    setItemToDelete({ type: 'allocation', id })
    setDeleteDialogOpen(true)
  }

  async function handleDeleteAllocationConfirm() {
    if (!itemToDelete || itemToDelete.type !== 'allocation') return
    try {
      await savingsApi.deleteAllocation(itemToDelete.id)
      loadData()
    } catch (error) {
      showError(error, "Could not delete allocation")
    }
  }

  async function handleDeleteConfirm() {
    if (!itemToDelete) return
    if (itemToDelete.type === 'pot') {
      await handleDeletePotConfirm()
    } else if (itemToDelete.type === 'allocation') {
      await handleDeleteAllocationConfirm()
    }
  }

  async function loadPotTransactions(potID: number) {
    setLoadingTransactions(true)
    try {
      const response = await transactionsApi.getBySavingsPot(potID)
      setPotTransactions(response.data || [])
    } catch (error) {
      showError(error, "Could not load pot transactions")
    } finally {
      setLoadingTransactions(false)
    }
  }

  function handleViewTransactions(potID: number) {
    if (viewingTransactionsPotID === potID) {
      setViewingTransactionsPotID(null)
      setPotTransactions([])
    } else {
      setViewingTransactionsPotID(potID)
      loadPotTransactions(potID)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className={theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"}>Loading savings...</p>
      </div>
    )
  }

  const savingsBalance = summary?.savings_balance
    ? parseFloat(summary.savings_balance)
    : 0
  const totalAllocated = summary ? parseFloat(summary.total_allocated) : 0
  // Only known once the real savings balance has been entered
  const unallocated = summary?.unallocated != null ? parseFloat(summary.unallocated) : 0
  const hasBalance = summary?.unallocated != null
  const pots = summary?.pots || []

  return (
    <>
    <div className="space-y-8" data-tutorial="savings-page">
      <FlashMessage message={message} />
      <div className="flex items-center justify-between">
        <div>
          <h1 className={cn(
            "text-2xl font-bold tracking-tight flex items-center gap-3 mb-2",
            theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"
          )}>
            <IconChip icon={Landmark} size="lg" />
            Savings
          </h1>
          <p className={theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"}>
            Break your savings into pots and track allocations
          </p>
        </div>
        <Button onClick={() => setShowPotForm(!showPotForm)}>
          <Plus className="h-4 w-4 mr-2" />
          Add pot
        </Button>
      </div>

      {/* Balance comparison panel */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
        <Card className={cn(
          "border",
          "glass-card tone-edge tone-gold col-span-2 md:col-span-1"
        )}>
          <CardHeader className="flex flex-row items-center justify-between gap-2 p-4 pb-1 sm:p-6 sm:pb-2">
            <CardTitle className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
              Actual savings balance
            </CardTitle>
            <button
              onClick={() => setEditingBalance(!editingBalance)}
              aria-label="Edit savings balance"
              className={cn("p-2 -m-2", theme === "light" ? "text-[#6C7A73] hover:text-[#1F2A24]" : "text-[#B5AD9F] hover:text-[#EDEBE6]")}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            {editingBalance ? (
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  step="0.01"
                  value={balanceInput}
                  onChange={(e) => setBalanceInput(e.target.value)}
                  className="h-8 text-sm"
                  placeholder="0.00"
                />
                <Button size="sm" onClick={handleSaveBalance}>
                  <Check className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <div className={cn("text-lg sm:text-2xl font-bold", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
                {summary?.savings_balance
                  ? formatCurrency(savingsBalance)
                  : "Not set"}
              </div>
            )}
            <p className={cn("text-xs mt-1", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
              Enter your actual bank savings balance
            </p>
          </CardContent>
        </Card>

        <Card className={cn(
          "border",
          "glass-card tone-edge tone-sky"
        )}>
          <CardHeader className="flex flex-row items-center justify-between gap-2 p-4 pb-1 sm:p-6 sm:pb-2">
            <CardTitle className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
              Total allocated
            </CardTitle>
            <Landmark className={cn("h-4 w-4", theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]")} />
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            <div className={cn("text-lg sm:text-2xl font-bold", theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]")}>
              {formatCurrency(totalAllocated)}
            </div>
            <p className={cn("text-xs mt-1", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
              Sum of all pot allocations
            </p>
          </CardContent>
        </Card>

        <Card className={cn(
          "border",
          "glass-card tone-edge tone-terracotta"
        )}>
          <CardHeader className="flex flex-row items-center justify-between gap-2 p-4 pb-1 sm:p-6 sm:pb-2">
            <CardTitle className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
              Unallocated
            </CardTitle>
            {unallocated >= 0 ? (
              <ArrowUpRight className={cn("h-4 w-4", theme === "light" ? "text-[#D9B44A]" : "text-[#C9A24A]")} />
            ) : (
              <ArrowDownRight className="h-4 w-4 text-red-400" />
            )}
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            <div
              className={cn("text-lg sm:text-2xl font-bold",
                unallocated >= 0
                  ? theme === "light" ? "text-[#D9B44A]" : "text-[#C9A24A]"
                  : "text-red-400"
              )}
            >
              {hasBalance ? formatCurrency(Math.abs(unallocated)) : "-"}
            </div>
            <p className={cn("text-xs mt-1", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
              {!hasBalance
                ? "Enter your savings balance to see what isn't in a pot yet"
                : unallocated >= 0
                  ? "In your savings account but not in a pot yet"
                  : "Your pots add up to more than your savings balance"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Allocation bar — visual breakdown */}
      {pots.length > 0 && savingsBalance > 0 && (
        <Card className={cn(
          "border",
          "glass-card"
        )}>
          <CardHeader className="pb-3">
            <CardTitle className={cn("text-sm font-medium", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>Allocation breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-6 bg-secondary rounded-full overflow-hidden flex">
              {pots.map((pot) => {
                const allocated = pot.allocated ? parseFloat(pot.allocated) : 0
                const pct = savingsBalance > 0 ? (allocated / savingsBalance) * 100 : 0
                if (pct <= 0) return null
                return (
                  <div
                    key={pot.id}
                    className="h-full transition-all relative group"
                    style={{
                      width: `${Math.min(pct, 100)}%`,
                      backgroundColor: pot.colour || "#6BAF92",
                    }}
                    title={`${pot.name}: ${formatCurrency(allocated)}`}
                  >
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <span className="text-[10px] font-bold text-white drop-shadow">
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                )
              })}
              {unallocated > 0 && (
                <div
                  className="h-full bg-gray-300"
                  style={{
                    width: `${(unallocated / savingsBalance) * 100}%`,
                  }}
                  title={`Unallocated: ${formatCurrency(unallocated)}`}
                />
              )}
            </div>
            <div className="flex flex-wrap gap-3 mt-3">
              {pots.map((pot) => {
                const allocated = pot.allocated ? parseFloat(pot.allocated) : 0
                if (allocated <= 0) return null
                return (
                  <div key={pot.id} className="flex items-center gap-1.5 text-xs">
                    <div
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: pot.colour || "#6BAF92" }}
                    />
                    <span className="text-muted-foreground">{pot.name}</span>
                  </div>
                )
              })}
              {unallocated > 0 && (
                <div className="flex items-center gap-1.5 text-xs">
                  <div className="h-2.5 w-2.5 rounded-full bg-gray-300" />
                  <span className="text-muted-foreground">Unallocated</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Forecast panel */}
      {forecast && parseFloat(forecast.total_monthly) > 0 && (
        <Card className={cn(
          "border",
          "glass-card"
        )} data-tutorial="savings-forecast">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className={cn(
              "flex items-center gap-2",
              theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"
            )}>
              <TrendingUp className={cn("h-4 w-4", theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]")} />
              Savings forecast
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowForecast(!showForecast)}
            >
              {showForecast ? "Hide details" : "Show details"}
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
              <div className="text-center p-3 rounded-lg bg-secondary/50">
                <p className="text-xs text-muted-foreground mb-1">Monthly contributions</p>
                <p className="text-base sm:text-lg font-bold text-primary">
                  {formatCurrency(forecast.total_monthly)}
                </p>
              </div>
              <div className="text-center p-3 rounded-lg bg-secondary/50">
                <p className="text-xs text-muted-foreground mb-1">Projected in 3 months</p>
                <p className="text-base sm:text-lg font-bold">
                  {formatCurrency(forecast.projected_total_3mo)}
                </p>
              </div>
              <div className="text-center p-3 rounded-lg bg-secondary/50">
                <p className="text-xs text-muted-foreground mb-1">Projected in 6 months</p>
                <p className="text-base sm:text-lg font-bold">
                  {formatCurrency(forecast.projected_total_6mo)}
                </p>
              </div>
              <div className="text-center p-3 rounded-lg bg-secondary/50">
                <p className="text-xs text-muted-foreground mb-1">Projected in 12 months</p>
                <p className={cn("text-base sm:text-lg font-bold", theme === "light" ? "text-[#D9B44A]" : "text-[#C9A24A]")}>
                  {formatCurrency(forecast.projected_total_12mo)}
                </p>
              </div>
            </div>

            {showForecast && (
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-secondary/30">
                      <th className="text-left p-3 font-medium">Pot</th>
                      <th className="text-right p-3 font-medium">Current</th>
                      <th className="text-right p-3 font-medium">Contribution</th>
                      <th className="text-right p-3 font-medium">3 months</th>
                      <th className="text-right p-3 font-medium">6 months</th>
                      <th className="text-right p-3 font-medium">12 months</th>
                      <th className="text-right p-3 font-medium">Target date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {forecast.pots.map((f) => (
                      <tr key={f.pot_id} className="border-b last:border-0">
                        <td className="p-3 font-medium">{f.pot_name}</td>
                        <td className="p-3 text-right">{formatCurrency(f.allocated)}</td>
                        <td className="p-3 text-right">
                          {f.contribution
                            ? `${formatCurrency(f.contribution)}/${f.contribution_period?.slice(0, 2) ?? "mo"}`
                            : "—"}
                        </td>
                        <td className="p-3 text-right">{formatCurrency(f.projections[0])}</td>
                        <td className="p-3 text-right">{formatCurrency(f.projections[1])}</td>
                        <td className={cn("p-3 text-right font-medium", theme === "light" ? "text-[#D9B44A]" : "text-[#C9A24A]")}>
                          {formatCurrency(f.projections[2])}
                        </td>
                        <td className="p-3 text-right">
                          {f.target_date ? (
                            <span className="flex items-center justify-end gap-1 text-xs">
                              <Calendar className="h-3 w-3" />
                              {new Date(f.target_date).toLocaleDateString("en-ZA", {
                                year: "numeric",
                                month: "short",
                              })}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* New pot form */}
      {showPotForm && <ScrollIntoViewAnchor trigger={editingPot?.id ?? "new"} />}
      {showPotForm && (
        <Card className={cn(
          "border",
          "glass-card"
        )}>
          <CardHeader>
            <CardTitle className={theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"}>
              {editingPot ? "Edit savings pot" : "New savings pot"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreatePot}
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="space-y-2">
                <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Name</label>
                <Input
                  placeholder="e.g. Emergency fund"
                  value={potForm.name}
                  onChange={(e) =>
                    setPotForm({ ...potForm, name: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
                  Target amount (optional)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={potForm.target}
                  onChange={(e) =>
                    setPotForm({ ...potForm, target: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="pot-target-date" className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
                  Reach it by (optional)
                </label>
                <Input
                  id="pot-target-date"
                  type="date"
                  value={potForm.target_date}
                  onChange={(e) => setPotForm({ ...potForm, target_date: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Colour</label>
                <div className="flex gap-1.5 flex-wrap items-center">
                  {COLOUR_OPTIONS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      className={`h-7 w-7 rounded-full border-2 transition-all ${
                        potForm.colour === c.value
                          ? "border-foreground scale-110"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: c.value }}
                      onClick={() =>
                        setPotForm({ ...potForm, colour: c.value })
                      }
                      title={c.label}
                    />
                  ))}
                  <input
                    type="color"
                    value={potForm.colour}
                    onChange={(e) => setPotForm({ ...potForm, colour: e.target.value })}
                    className="h-7 w-7 rounded-full border-2 cursor-pointer overflow-hidden"
                    title="Custom color"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
                  Contribution (optional)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={potForm.contribution}
                  onChange={(e) =>
                    setPotForm({ ...potForm, contribution: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
                  Contribution period
                </label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
                  value={potForm.contribution_period}
                  onChange={(e) =>
                    setPotForm({ ...potForm, contribution_period: e.target.value })
                  }
                >
                  <option value="weekly">Weekly</option>
                  <option value="fortnightly">Fortnightly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Icon (emoji)</label>
                <Input
                  placeholder="e.g. 🏦"
                  value={potForm.icon}
                  onChange={(e) =>
                    setPotForm({ ...potForm, icon: e.target.value })
                  }
                  maxLength={4}
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4 flex gap-2">
                <Button type="submit">{editingPot ? "Update pot" : "Save pot"}</Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowPotForm(false)
                    setEditingPot(null)
                    setPotForm({ name: "", icon: "", colour: "#6BAF92", target: "", target_date: "", contribution: "", contribution_period: "monthly" })
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Savings pots grid */}
      {pots.length === 0 ? (
        <div className="text-center py-16">
          <Landmark className={cn(
            "h-12 w-12 mx-auto mb-4",
            theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"
          )} />
          <h2 className={cn(
            "text-lg font-semibold mb-1",
            theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"
          )}>No savings pots yet</h2>
          <p className={cn("text-sm", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
            Create pots to break your savings into categories.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {pots.map((pot) => {
            const allocated = pot.allocated ? parseFloat(pot.allocated) : 0
            const target = pot.target ? parseFloat(pot.target) : null
            const progressPct =
              target && target > 0
                ? Math.min((allocated / target) * 100, 100)
                : null
            const potAllocations = allocations.filter(
              (a) => a.savings_pot_id === pot.id
            )
            const potForecast = forecast?.pots.find((f) => f.pot_id === pot.id)

            return (
              <Card key={pot.id} style={toneStyle(pot.colour)} className={cn(
                "border",
                "glass-card tone-wash"
              )}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div
                      className="h-9 w-9 rounded-full flex items-center justify-center text-sm text-white font-bold flex-shrink-0"
                      style={{
                        backgroundColor: pot.colour || "#6BAF92",
                      }}
                    >
                      {pot.icon || pot.name[0]}
                    </div>
                    <div className="min-w-0">
                      <CardTitle className={cn("text-base break-words", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>{pot.name}</CardTitle>
                      {target !== null && (
                        <p className={cn("text-xs", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
                          Target: {formatCurrency(target)}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn(theme === "light" ? "text-[#6C7A73] hover:text-[#1F2A24]" : "text-[#B5AD9F] hover:text-[#EDEBE6]", "-mt-1")}
                      onClick={() => handleEditPotClick(pot)}
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn(theme === "light" ? "text-[#6C7A73] hover:text-red-400" : "text-[#B5AD9F] hover:text-red-400", "-mt-1")}
                      onClick={() => handleDeletePotClick(pot.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className={cn("text-2xl font-bold", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
                    {formatCurrency(allocated)}
                  </div>

                  {/* Progress to target */}
                  {progressPct !== null && (
                    <div className="space-y-1">
                      <div className="h-2 bg-secondary rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${progressPct}%`,
                            backgroundColor: pot.colour || "#6BAF92",
                          }}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {progressPct.toFixed(0)}% of target
                        {pot.target_date && ` by ${new Date(pot.target_date).toLocaleDateString("en-ZA", { month: "short", year: "numeric" })}`}
                      </p>
                      {pot.monthly_needed && parseFloat(pot.monthly_needed) > 0 && (
                        <p className={cn("text-xs font-medium", theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]")}>
                          Save {formatCurrency(pot.monthly_needed)} a month to get there
                        </p>
                      )}
                    </div>
                  )}

                  {/* Contribution & forecast info */}
                  {potForecast?.contribution && (
                    <div className="rounded-md bg-secondary/50 p-2.5 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Contribution</span>
                        <span className="font-medium">
                          {formatCurrency(potForecast.contribution)}/{potForecast.contribution_period?.slice(0, 2) ?? "mo"}
                        </span>
                      </div>
                      {potForecast.months_to_target != null && (
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Target reached in</span>
                          <span className={cn("font-medium flex items-center gap-1", theme === "light" ? "text-[#D9B44A]" : "text-[#C9A24A]")}>
                            <Calendar className="h-3 w-3" />
                            {potForecast.months_to_target} month{potForecast.months_to_target !== 1 ? "s" : ""}
                          </span>
                        </div>
                      )}
                      {potForecast.target_date && (
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Estimated date</span>
                          <span className="font-medium">
                            {new Date(potForecast.target_date).toLocaleDateString("en-ZA", {
                              year: "numeric",
                              month: "short",
                            })}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Allocation actions */}
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="col-span-2"
                      onClick={() => {
                        setAllocatingPotID(
                          allocatingPotID === pot.id ? null : pot.id
                        )
                        setAllocForm({
                          amount: "",
                          notes: "",
                          isWithdrawal: false,
                        })
                      }}
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" />
                      Allocate
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="w-full"
                      onClick={() =>
                        setViewingPotID(
                          viewingPotID === pot.id ? null : pot.id
                        )
                      }
                    >
                      {viewingPotID === pot.id ? "Hide" : "History"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="w-full"
                      onClick={() => handleViewTransactions(pot.id)}
                    >
                      {viewingTransactionsPotID === pot.id ? "Hide" : "Transactions"}
                    </Button>
                  </div>

                  {/* Inline allocation form */}
                  {allocatingPotID === pot.id && (
                    <form
                      onSubmit={handleCreateAllocation}
                      className="space-y-2 pt-2 border-t"
                    >
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant={
                            !allocForm.isWithdrawal ? "default" : "outline"
                          }
                          onClick={() =>
                            setAllocForm({
                              ...allocForm,
                              isWithdrawal: false,
                            })
                          }
                        >
                          Deposit
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={
                            allocForm.isWithdrawal ? "default" : "outline"
                          }
                          onClick={() =>
                            setAllocForm({
                              ...allocForm,
                              isWithdrawal: true,
                            })
                          }
                        >
                          Withdraw
                        </Button>
                      </div>
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="Amount"
                        value={allocForm.amount}
                        onChange={(e) =>
                          setAllocForm({
                            ...allocForm,
                            amount: e.target.value,
                          })
                        }
                        required
                      />
                      <Input
                        placeholder="Notes (optional)"
                        value={allocForm.notes}
                        onChange={(e) =>
                          setAllocForm({
                            ...allocForm,
                            notes: e.target.value,
                          })
                        }
                      />
                      <div className="flex gap-2">
                        <Button type="submit" size="sm">
                          Save
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setAllocatingPotID(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  )}

                  {/* Allocation history */}
                  {viewingPotID === pot.id && (
                    <div className="pt-2 border-t space-y-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        Recent allocations
                      </p>
                      {potAllocations.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          No allocations yet
                        </p>
                      ) : (
                        potAllocations.slice(0, 5).map((alloc) => {
                          const amt = parseFloat(alloc.amount)
                          const isDeposit = amt >= 0
                          return (
                            <div
                              key={alloc.id}
                              className="flex items-center justify-between text-sm"
                            >
                              <div className="flex items-center gap-1.5">
                                {isDeposit ? (
                                  <ArrowUpRight className={cn("h-3 w-3", theme === "light" ? "text-[#D9B44A]" : "text-[#C9A24A]")} />
                                ) : (
                                  <ArrowDownRight className="h-3 w-3 text-red-500" />
                                )}
                                <span className="text-xs text-muted-foreground truncate max-w-[120px]">
                                  {alloc.notes || (isDeposit ? "Deposit" : "Withdrawal")}
                                </span>
                                <button
                                  className="text-muted-foreground hover:text-destructive"
                                  onClick={() =>
                                    handleDeleteAllocationClick(alloc.id)
                                  }
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          )
                        })
                      )}
                    </div>
                  )}

                  {/* Transactions table */}
                  {viewingTransactionsPotID === pot.id && (
                    <div className="pt-2 border-t space-y-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        Transactions
                      </p>
                      {loadingTransactions ? (
                        <p className="text-xs text-muted-foreground">Loading transactions...</p>
                      ) : potTransactions.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No transactions yet</p>
                      ) : (
                        <div className="border rounded-lg overflow-hidden">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b bg-secondary/30">
                                <th className="text-left p-2 font-medium">Date</th>
                                <th className="text-left p-2 font-medium">Description</th>
                                <th className="text-right p-2 font-medium">Amount</th>
                              </tr>
                            </thead>
                            <tbody>
                              {potTransactions.map((txn) => (
                                <tr key={txn.id} className="border-b last:border-0">
                                  <td className="p-2 text-muted-foreground">
                                    {new Date(txn.date).toLocaleDateString()}
                                  </td>
                                  <td className="p-2">
                                    {txn.description || txn.category?.name || "Transaction"}
                                  </td>
                                  <td className={cn(
                                    "p-2 text-right font-medium",
                                    txn.type === "income" ? (theme === "light" ? "text-[#D9B44A]" : "text-[#C9A24A]") : "text-red-400"
                                  )}>
                                    {txn.type === "income" ? "+" : "-"}
                                    {formatCurrency(parseFloat(txn.amount))}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title={itemToDelete?.type === 'pot' ? "Delete savings pot" : "Delete allocation"}
        description={itemToDelete?.type === 'pot' 
          ? "Are you sure you want to delete this savings pot? This action cannot be undone." 
          : "Are you sure you want to delete this allocation? This action cannot be undone."}
        onConfirm={handleDeleteConfirm}
        confirmText="Delete"
        cancelText="Cancel"
        variant="destructive"
      />
    </div>
    </>
  )
}
