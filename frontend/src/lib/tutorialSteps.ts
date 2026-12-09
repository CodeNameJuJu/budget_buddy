import { TutorialStep } from "@/contexts/TutorialContext"

// A short tour of the main sections, offered at the end of setup and from the
// user guide. Setup itself is done by the setup wizard, so the tour only shows
// where things are.
export const tourSteps: TutorialStep[] = [
  {
    id: "home",
    title: "Safe to spend",
    description: "The money you can still spend before payday, after setting aside what's left in your budgets and bills. Below it: how each budget is doing and your latest transactions.",
    target: "safe-to-spend",
    position: "bottom",
    route: "/",
  },
  {
    id: "budgets",
    title: "Budgets and bills",
    description: "Each budget shows how much you've spent this month. Click one to see exactly which transactions counted towards it.",
    target: "budgets-page",
    position: "bottom",
    route: "/budgets",
  },
  {
    id: "bills",
    title: "Capture your bills",
    description: "When a debit order or bill goes off, capture it here, changing the amount if this month's is different. A budget with bills is sized from them, so keep the amounts up to date.",
    target: "bills-page",
    position: "bottom",
    route: "/budgets?tab=bills",
  },
  {
    id: "income",
    title: "Your income",
    description: "Add your salary - and your partner's - once with its pay day. It's recorded for you automatically every month.",
    target: "income-page",
    position: "bottom",
    route: "/budgets?tab=income",
  },
  {
    id: "transactions",
    title: "Record what you spend",
    description: "Add income and spending as it happens. Pick a category and it counts towards that budget automatically.",
    target: "add-transaction-button",
    position: "bottom",
    route: "/transactions",
  },
  {
    id: "savings",
    title: "Savings and credit",
    description: "Put money aside in savings pots for your goals, and track credit cards or loans you're paying off.",
    target: "savings-page",
    position: "bottom",
    route: "/savings",
  },
  {
    id: "insights",
    title: "Insights",
    description: "Once you've added a few weeks of transactions, see your spending trends and where your money goes. Alerts, such as a budget running low or a bill that's due, appear in the bell at the top.",
    target: "analytics-page",
    position: "bottom",
    route: "/insights",
  },
  {
    id: "done",
    title: "That's it",
    description: "You can replay this tour any time from the user guide in your profile menu.",
    target: "dashboard",
    position: "bottom",
    route: "/",
  },
]
