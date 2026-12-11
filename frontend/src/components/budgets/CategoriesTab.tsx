import { useEffect, useState } from "react"
import ScrollIntoViewAnchor from "@/components/ScrollIntoViewAnchor"
import { Plus, Trash2, Tags, Edit2 } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FlashMessage } from "@/components/ui/flash-message"
import CategoryRulesCard from "@/components/CategoryRulesCard"
import { useFlashMessage } from "@/hooks/useFlashMessage"
import { categoriesApi, type Category } from "@/lib/api"
import { useAccount } from "@/contexts/AccountContext"
import { useTheme } from "@/contexts/ThemeContext"
import { cn, haptic } from "@/lib/utils"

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


// The Categories tab of Budgets and bills, with the rules that file
// transactions into them
export default function CategoriesTab() {
  const { theme } = useTheme()
  const { accountId } = useAccount()
  const { message, showMessage } = useFlashMessage()
  const [categories, setCategories] = useState<Category[]>([])
  const [showCategoryForm, setShowCategoryForm] = useState(false)
  const [filterType, setFilterType] = useState<string>("")
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [categoryForm, setCategoryForm] = useState({
    name: "",
    type: "expense" as "income" | "expense",
    colour: "#6BAF92",
    icon: "",
  })
  // Nothing is removed until the user confirms in the dialog
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null)

  useEffect(() => {
    if (accountId) loadCategories()
  }, [accountId])

  function getErrorMessage(error: unknown, fallback: string): string {
    return error instanceof Error && error.message ? error.message : fallback
  }

  async function loadCategories() {
    if (!accountId) return
    try {
      const response = await categoriesApi.list(accountId)
      setCategories(response.data || [])
    } catch {
      showMessage("error", "Could not load your categories")
    }
  }

  // Category functions
  async function handleCategorySubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!accountId) return

    try {
      if (editingCategory) {
        await categoriesApi.update(editingCategory.id, {
          name: categoryForm.name,
          type: categoryForm.type,
          colour: categoryForm.colour || undefined,
          icon: categoryForm.icon || undefined,
        })
        setEditingCategory(null)
      } else {
        await categoriesApi.create({
          account_id: accountId,
          name: categoryForm.name,
          type: categoryForm.type,
          colour: categoryForm.colour,
          icon: categoryForm.icon,
        })
      }
    } catch (error) {
      showMessage("error", getErrorMessage(error, "Could not save the category"))
      return
    }

    haptic()
    setCategoryForm({ name: "", type: "expense", colour: "#6BAF92", icon: "" })
    setShowCategoryForm(false)
    loadCategories()
  }

  async function handleDeleteCategory(id: number) {
    if (!accountId) return
    try {
      await categoriesApi.delete(id)
      loadCategories()
    } catch (error) {
      showMessage("error", getErrorMessage(error, "Failed to delete category"))
    }
  }

  function handleEditCategory(category: Category) {
    setEditingCategory(category)
    setCategoryForm({
      name: category.name,
      type: category.type,
      colour: category.colour || "#6BAF92",
      icon: category.icon || "",
    })
    setShowCategoryForm(true)
  }

  const incomeCategories = categories.filter((c) => c.type === "income")
  const expenseCategories = categories.filter((c) => c.type === "expense")

  return (
    <>
      <FlashMessage message={message} />
      <div className="space-y-4 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2" data-tutorial="categories-page">
          <div>
            <h2 className={cn("text-lg sm:text-xl font-semibold", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>Categories</h2>
            <p className={cn("text-xs sm:text-sm", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Organise your transactions</p>
          </div>
          <Button onClick={() => setShowCategoryForm(!showCategoryForm)} size="sm" className="w-full sm:w-auto">
            <Plus className="h-4 w-4 mr-2" />
            Add category
          </Button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-2">
          <Button variant={filterType === "" ? "default" : "outline"} size="sm" onClick={() => setFilterType("")}>All</Button>
          <Button variant={filterType === "income" ? "default" : "outline"} size="sm" onClick={() => setFilterType("income")}>Income</Button>
          <Button variant={filterType === "expense" ? "default" : "outline"} size="sm" onClick={() => setFilterType("expense")}>Expense</Button>
        </div>

        {/* Add/Edit category form */}
        {showCategoryForm && <ScrollIntoViewAnchor trigger={editingCategory?.id ?? "new"} />}
        {showCategoryForm && (
          <Card className={cn("border", "glass-card")}>
            <CardHeader>
              <CardTitle className={cn("text-base sm:text-lg", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
                {editingCategory ? "Edit category" : "New category"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCategorySubmit} className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-2">
                  <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Name</label>
                  <Input placeholder="e.g. Groceries" value={categoryForm.name} onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })} required />
                </div>
                <div className="space-y-2">
                  <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Type</label>
                  <select className={cn("flex h-9 w-full rounded-md border px-3 py-1 text-sm shadow-sm", "glass-input")} value={categoryForm.type} onChange={(e) => setCategoryForm({ ...categoryForm, type: e.target.value as "income" | "expense" })}>
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Colour</label>
                  <div className="flex gap-1.5 flex-wrap items-center">
                    {COLOUR_OPTIONS.map((c) => (
                      <button key={c.value} type="button" className={`h-7 w-7 rounded-full border-2 transition-all ${categoryForm.colour === c.value ? "border-foreground scale-110" : "border-transparent"}`} style={{ backgroundColor: c.value }} onClick={() => setCategoryForm({ ...categoryForm, colour: c.value })} title={c.label} />
                    ))}
                    <input type="color" value={categoryForm.colour} onChange={(e) => setCategoryForm({ ...categoryForm, colour: e.target.value })} className="h-7 w-7 rounded-full border-2 cursor-pointer overflow-hidden" title="Custom color" />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className={cn("text-sm font-medium", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Icon (emoji)</label>
                  <Input placeholder="e.g. 🛒" value={categoryForm.icon} onChange={(e) => setCategoryForm({ ...categoryForm, icon: e.target.value })} maxLength={4} />
                </div>
                <div className="sm:col-span-2 lg:col-span-4 flex gap-2">
                  <Button type="submit">{editingCategory ? "Update category" : "Save category"}</Button>
                  <Button type="button" variant="outline" onClick={() => { setShowCategoryForm(false); setEditingCategory(null); setCategoryForm({ name: "", type: "expense", colour: "#6BAF92", icon: "" }) }}>Cancel</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Categories */}
        {categories.length === 0 ? (
          <div className="text-center py-16">
            <Tags className={cn("h-12 w-12 mx-auto mb-4", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")} />
            <h2 className={cn("text-lg font-semibold mb-1", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>No categories yet</h2>
            <p className={cn("text-sm", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>Create categories to organise your transactions.</p>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2" data-tutorial="categories-list">
            {/* Income categories */}
            {(filterType === "" || filterType === "income") && incomeCategories.length > 0 && (
              <Card className={cn("border", "glass-card")}>
                <CardHeader>
                  <CardTitle className={cn("text-base flex items-center gap-2", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
                    <Badge variant="default" className="text-xs">Income</Badge>
                    <span>{incomeCategories.length} categories</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {incomeCategories.map((cat) => (
                      <div key={cat.id} className={cn("flex items-center justify-between p-3 rounded-md border transition-colors", theme === "light" ? "border-[#E6E0D6] hover:bg-[#6BAF92]/20" : "border-[#38352F] hover:bg-[#6BAF92]/20")}>
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 rounded-full flex items-center justify-center text-sm" style={{ backgroundColor: cat.colour || "#6BAF92" }}>{cat.icon || cat.name[0]}</div>
                          <span className={cn("text-sm font-medium", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>{cat.name}</span>
                        </div>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className={cn(theme === "light" ? "text-[#6C7A73] hover:text-[#1F2A24]" : "text-[#B5AD9F] hover:text-[#EDEBE6]")} onClick={() => handleEditCategory(cat)}><Edit2 className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" className={cn(theme === "light" ? "text-[#6C7A73] hover:text-red-400" : "text-[#B5AD9F] hover:text-red-400")} onClick={() => setCategoryToDelete(cat)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Expense categories */}
            {(filterType === "" || filterType === "expense") && expenseCategories.length > 0 && (
              <Card className={cn("border", "glass-card")}>
                <CardHeader>
                  <CardTitle className={cn("text-base flex items-center gap-2", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
                    <Badge variant="destructive" className="text-xs">Expense</Badge>
                    <span>{expenseCategories.length} categories</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {expenseCategories.map((cat) => (
                      <div key={cat.id} className={cn("flex items-center justify-between p-3 rounded-md border transition-colors", theme === "light" ? "border-[#E6E0D6] hover:bg-[#6BAF92]/20" : "border-[#38352F] hover:bg-[#6BAF92]/20")}>
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 rounded-full flex items-center justify-center text-sm text-white" style={{ backgroundColor: cat.colour || "#C97C5D" }}>{cat.icon || cat.name[0]}</div>
                          <span className={cn("text-sm font-medium", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>{cat.name}</span>
                        </div>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className={cn(theme === "light" ? "text-[#6C7A73] hover:text-[#1F2A24]" : "text-[#B5AD9F] hover:text-[#EDEBE6]")} onClick={() => handleEditCategory(cat)}><Edit2 className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" className={cn(theme === "light" ? "text-[#6C7A73] hover:text-red-400" : "text-[#B5AD9F] hover:text-red-400")} onClick={() => setCategoryToDelete(cat)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>

      {categories.length > 0 && <CategoryRulesCard categories={categories} />}

      <ConfirmDialog
        open={categoryToDelete !== null}
        onOpenChange={(open) => !open && setCategoryToDelete(null)}
        title="Delete category"
        description={`Are you sure you want to delete "${categoryToDelete?.name}"? Transactions and budgets using it will keep their history but lose the category.`}
        onConfirm={() => categoryToDelete && handleDeleteCategory(categoryToDelete.id)}
        confirmText="Delete"
        cancelText="Cancel"
        variant="destructive"
      />
    </>
  )
}
