import { useNavigate } from "react-router-dom"
import { ArrowLeftRight, ArrowRight, BarChart3, CheckCircle, Home, Landmark, PiggyBank, PlayCircle, TrendingUp } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useTheme } from "@/contexts/ThemeContext"
import { useTutorial } from "@/contexts/TutorialContext"
import { tourSteps } from "@/lib/tutorialSteps"
import { cn } from "@/lib/utils"

// The monthly routine the app is built around, in the order a new user follows it
const routine = [
  { title: "Set your payday and income", text: "Your month - and every budget - starts on payday. Add your salary once and it is recorded for you every month." },
  { title: "Add your bills", text: "Rent, debit orders and subscriptions. A budget with bills is sized from them, so you never have to guess." },
  { title: "Set limits for everyday spending", text: "Groceries, fuel and eating out change month to month, so give them a limit instead." },
  { title: "Record what you spend", text: "Add transactions as they happen. Each one counts towards its category's budget." },
  { title: "Capture your bills each month", text: "When a bill goes off, capture it from the Bills tab instead of typing it in again. Change the amount when a bill varies, such as electricity, and undo a capture straight after if you made a mistake." },
  { title: "Check what's safe to spend", text: "Home shows how much you can still spend before payday once your budgets and bills are covered." },
  { title: "Look back", text: "Insights shows your spending trends and where your money goes. The bell at the top tells you when a budget runs low, a bill is due or payday arrives." },
]

const sections = [
  {
    icon: Home,
    title: "Home",
    path: "/",
    description: "Safe to spend until payday, budget progress and recent transactions. Use Customise to choose what you see.",
  },
  {
    icon: PiggyBank,
    title: "Budgets and bills",
    path: "/budgets",
    description: "Budgets for each category, the bills that set them, your regular income and your categories. Click a budget to see what counted towards it.",
  },
  {
    icon: ArrowLeftRight,
    title: "Transactions",
    path: "/transactions",
    description: "Everything coming in and going out this month. Filter, add or export to a spreadsheet.",
  },
  {
    icon: Landmark,
    title: "Savings and credit",
    path: "/savings",
    description: "Savings pots for your goals, and credit cards or loans you are paying off. Moving money into savings is not counted as spending.",
  },
  {
    icon: BarChart3,
    title: "Insights",
    path: "/insights",
    description: "Spending trends, a breakdown by category and your financial health score. Alerts are in the bell at the top; choose which you get in your profile.",
  },
]

export default function UserGuidePage() {
  const { theme } = useTheme()
  const navigate = useNavigate()
  const { startTutorial } = useTutorial()
  const mutedText = theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"
  const strongText = theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"
  const accentText = theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]"

  function handleStartTour() {
    startTutorial(tourSteps)
    navigate("/")
  }

  /* -------------------------------- */
  /* RENDER METHODS */
  /* -------------------------------- */

  function renderRoutine() {
    return (
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className={cn("flex items-center gap-2", strongText)}>
            <CheckCircle className={cn("h-5 w-5", accentText)} />
            How it works
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-4">
            {routine.map((item, index) => (
              <li key={item.title} className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold bg-[#6BAF92] text-white">
                  {index + 1}
                </span>
                <div>
                  <p className={cn("font-semibold", strongText)}>{item.title}</p>
                  <p className={cn("text-sm", mutedText)}>{item.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    )
  }

  function renderSections() {
    return (
      <div className="space-y-4">
        <h2 className={cn("text-2xl font-bold", strongText)}>Where to find things</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {sections.map((section) => (
            <button
              key={section.title}
              type="button"
              onClick={() => navigate(section.path)}
              className="glass-card glass-hover text-left p-5 rounded-xl space-y-2 group"
            >
              <div className="flex items-center gap-2">
                <span className={cn("p-2 rounded-full", theme === "light" ? "bg-[#6BAF92]/20 text-[#6BAF92]" : "bg-[#88B39B]/20 text-[#88B39B]")}>
                  <section.icon className="h-5 w-5" />
                </span>
                <span className={cn("font-semibold flex-1", strongText)}>{section.title}</span>
                <ArrowRight className={cn("h-4 w-4 transition-transform group-hover:translate-x-1", mutedText)} />
              </div>
              <p className={cn("text-sm", mutedText)}>{section.description}</p>
            </button>
          ))}
        </div>
      </div>
    )
  }

  function renderTips() {
    const tips = [
      ["Little and often", "Adding transactions as they happen takes seconds; catching up at month end takes an hour."],
      ["Let bills do the maths", "Keep your bill amounts up to date and the budget amounts follow automatically."],
      ["Share the load", "Invite a partner from Partners in your profile menu to budget together on one account."],
    ]
    return (
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className={cn("flex items-center gap-2", strongText)}>
            <TrendingUp className={cn("h-5 w-5", theme === "light" ? "text-[#D9B44A]" : "text-[#C9A24A]")} />
            Tips
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {tips.map(([title, text]) => (
            <div key={title} className="flex items-start gap-3">
              <CheckCircle className={cn("h-4 w-4 mt-0.5 flex-shrink-0", accentText)} />
              <p className={mutedText}>
                <span className="font-semibold">{title}:</span> {text}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>
    )
  }

  function render() {
    return (
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className={cn("text-3xl font-bold tracking-tight mb-2", strongText)}>User guide</h1>
            <p className={cn("text-lg", mutedText)}>
              How to get the most out of <span className={cn("brand-name", accentText)}>Bêre Bietjie</span>
            </p>
          </div>
          <Button onClick={handleStartTour} variant="outline">
            <PlayCircle className="h-4 w-4 mr-2" />
            Take the tour
          </Button>
        </div>
        {renderRoutine()}
        {renderSections()}
        {renderTips()}
      </div>
    )
  }

  return render()
}
