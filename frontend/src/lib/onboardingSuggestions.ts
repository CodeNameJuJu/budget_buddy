// Starter categories and bills offered in the setup wizard. Nothing here is
// created unless the user picks it.

export interface SuggestedCategory {
  name: string
  type: "income" | "expense"
  colour: string
  // Usually a fixed monthly payment, so the wizard asks for it as a bill
  isUsuallyFixed?: boolean
  // Bills commonly paid from this category, offered as starting rows
  bills?: string[]
}

export const suggestedCategories: SuggestedCategory[] = [
  { name: "Salary", type: "income", colour: "#6BAF92" },
  { name: "Side income", type: "income", colour: "#88B39B" },

  { name: "Rent or bond", type: "expense", colour: "#C97C5D", isUsuallyFixed: true, bills: ["Rent"] },
  { name: "Groceries", type: "expense", colour: "#6BAF92" },
  { name: "Electricity and water", type: "expense", colour: "#D9B44A", isUsuallyFixed: true, bills: ["Municipal account"] },
  { name: "Transport and fuel", type: "expense", colour: "#88B39B" },
  { name: "Car payment", type: "expense", colour: "#C97C5D", isUsuallyFixed: true, bills: ["Vehicle finance"] },
  { name: "Cellphone and internet", type: "expense", colour: "#5E93B5", isUsuallyFixed: true, bills: ["Cellphone contract", "Fibre"] },
  { name: "Medical aid", type: "expense", colour: "#5E9C7E", isUsuallyFixed: true, bills: ["Medical aid premium"] },
  { name: "Insurance", type: "expense", colour: "#9C6FA0", isUsuallyFixed: true, bills: ["Car insurance", "Life cover"] },
  { name: "Subscriptions", type: "expense", colour: "#D9B44A", isUsuallyFixed: true, bills: ["Streaming", "Gym"] },
  { name: "School and childcare", type: "expense", colour: "#88B39B", isUsuallyFixed: true, bills: ["School fees"] },
  { name: "Eating out", type: "expense", colour: "#C97C5D" },
  { name: "Entertainment", type: "expense", colour: "#9C6FA0" },
  { name: "Clothing", type: "expense", colour: "#5E93B5" },
  { name: "Personal care", type: "expense", colour: "#B5AD9F" },
]

export const customCategoryColour = "#6BAF92"
