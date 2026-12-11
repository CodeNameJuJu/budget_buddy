// Release notes shown when the version number in the sidebar is clicked.
// Add a new entry at the top for each release and bump APP_VERSION (and the
// version in package.json) to match.

export interface Release {
  version: string
  date: string
  summary?: string
  features: string[]
  improvements: string[]
  fixes: string[]
}

export const releases: Release[] = [
  {
    version: "0.4.0",
    date: "11 December 2026",
    summary: "Imports that don't count things twice, and less tapping to keep things tidy.",
    features: [
      "Importing a statement recognises your bills: a bill you already captured that month is left out, and one you haven't is captured for you",
      "Transfers to savings in a statement can go straight into a savings pot, so they don't count as spending",
      "Mark paid on a bill reminder captures the bill, from the notification or the alerts bell",
      "Select several transactions and move them to another category in one go",
      "The app opens without a signal, showing the last version you loaded",
    ],
    improvements: [
      "Imports also leave out lines you recorded a few days earlier or later, such as pay that came in before payday",
      "The columns you set for your bank's statement are remembered for next time",
      "Choosing a different category from the one suggested offers to make a rule, so it's filed right next time",
      "Adding a purchase shows what's left in its budget, and warns you when it takes the budget over",
      "Transactions are grouped by day, with what you spent and received each day",
      "What's new closes with the Escape key and keeps the keyboard inside it",
    ],
    fixes: [
      "Removed a swipe-from-the-edge gesture for the menu that never worked",
    ],
  },
  {
    version: "0.3.0",
    date: "11 December 2026",
    summary: "Recording what you spend is quicker, from anywhere in the app.",
    features: [
      "A green + button on every page adds a transaction in one tap",
      "Import a bank statement: choose the CSV file from your bank, check each line and its category, and add them all at once. Lines you've already recorded are left out",
      "Search your transactions by description or notes, across every month",
      "Go back through earlier pay months on the Transactions page with the arrows",
      "Swipe a transaction to the left on your phone to delete it, and undo a delete straight after",
      "Add again on a transaction records it once more, dated today, such as a weekly fill-up",
      "No signal? New transactions are kept on your phone and sent when you're back online",
      "Pull down from the top of a page on your phone to refresh it",
    ],
    improvements: [
      "As you type a description, the category is picked from your category rules or from last time",
      "Descriptions you've used before are suggested with their amount and category, so a repeat purchase takes a tap",
      "Your most used categories show as buttons at the top of the category list",
      "Home opens straight away instead of waiting a second",
      "Empty lists say what to do next, with a button to do it",
      "Your phone gives a short buzz when something is saved",
      "What's new opens by itself once after each update",
    ],
    fixes: [],
  },
  {
    version: "0.2.13",
    date: "9 December 2026",
    features: [],
    improvements: [
      "In light mode the menu, top bar, tab bar and cards are back to sand, a shade darker than before so they stand out from the page",
    ],
    fixes: [],
  },
  {
    version: "0.2.12",
    date: "9 December 2026",
    features: [],
    improvements: [
      "In light mode the menu, the top bar and the tab bar on phones are khaki green, so they stand out from the page",
    ],
    fixes: [],
  },
  {
    version: "0.2.11",
    date: "9 December 2026",
    features: [],
    improvements: [
      "The top of the menu is tidier: the logo, name and tagline sit centred on their own lines, with the theme button in the corner",
    ],
    fixes: [],
  },
  {
    version: "0.2.10",
    date: "9 December 2026",
    features: [],
    improvements: [
      "The logo is bigger, on the home screen icon and inside the app, where it now sits on the page without a background",
    ],
    fixes: [
      "Installed apps pick up the new logo. On iPhone, remove the app from your home screen and add it again to see it",
    ],
  },
  {
    version: "0.2.9",
    date: "9 December 2026",
    features: [],
    improvements: [
      "A new logo: a sprout growing from a coin, because saving a little lets it grow. It shows on your home screen, in the browser tab, on the sign-in page and in the menu",
    ],
    fixes: [
      "The browser tab shows the app's icon again; it was missing on the live site",
    ],
  },
  {
    version: "0.2.8",
    date: "9 December 2026",
    features: [],
    improvements: [
      "The app opens faster on phones: it downloads less than half as much to show Home, and each page loads the first time you open it",
    ],
    fixes: [],
  },
  {
    version: "0.2.7",
    date: "9 December 2026",
    features: [
      "A tab bar at the bottom of the screen on phones takes you to Home, Budgets, Transactions, Savings and Insights in one tap",
      "Tap a transaction to edit it, or delete it from there",
    ],
    improvements: [
      "Adding a transaction asks only for the amount, description, category and date, with budget, account, notes and tags under More details",
      "Amount fields open the number pad, and tapping a field no longer zooms the page on iPhone",
      "Transactions and upcoming bills show their full names, without income, expense and recurring labels crowding them out",
      "Summary cards on Bills, Savings, Credit and Analytics sit side by side on phones, so pots and loans are higher up the page",
      "Spending trends on Home show each month on two lines, with month names instead of numbers",
      "Profile details are a compact list, and tabs fit on one row on phones",
      "Pages use more of the screen width on phones",
    ],
    fixes: [
      "Where your money goes on Home shows your spending by category instead of always saying there is no data",
      "The change against last cycle on Analytics is red when it went the wrong way",
      "History amounts no longer break across two lines",
      "Over-budget cards show how far over they are instead of 100% used",
      "Bills on wide screens no longer squash their text into a narrow column",
    ],
  },
  {
    version: "0.2.6",
    date: "9 December 2026",
    features: [],
    improvements: [
      "Category breakdown on Analytics shows as a ranked list on phones, with the amount, share of spending and number of transactions for each category",
      "Spending trends on phones start with income and expenses, and you can tap to show savings and budget used",
      "Chart amounts are shortened, for example R12,3k",
    ],
    fixes: [],
  },
  {
    version: "0.2.5",
    date: "9 December 2026",
    features: [],
    improvements: [
      "More colour in dark mode: each section has its own colour for its menu item, page icon and cards",
      "Budget and savings pot cards pick up their category or pot colour",
      "Muted text in dark mode is a warmer sand instead of grey",
      "More colours to choose from for categories and pots, including dusk blue and plum",
    ],
    fixes: [
      "Budget bars show amber and red again when you near or go over a limit, and a budget filled by its bills no longer shows red",
      "Due badges on bills are gold instead of green",
    ],
  },
  {
    version: "0.2.4",
    date: "9 December 2026",
    features: [
      "Capture a bill at a different amount when it varies from month to month, such as electricity",
      "Undo a capture straight after making it",
      "Add notes to a bill, such as an account number or reference",
    ],
    improvements: [
      "Bills are listed in the order they are paid, and overdue bills are flagged",
      "Capturing a bill again asks first, so a mis-tap no longer records it twice",
      "Expand or collapse every bill section at once on mobile",
      "Messages on the Bills tab float over the page instead of pushing it down",
      "Saving on the Income, Savings, Credit and Insights pages no longer jumps back to the top",
      "Pages open faster, as your account is only looked up once",
    ],
    fixes: [],
  },
  {
    version: "0.2.3",
    date: "9 December 2026",
    features: [],
    improvements: [
      "Bill sections can be collapsed on mobile, making the Bills tab easier to scan",
      "Capturing, editing or pausing a bill keeps you where you were on the page",
    ],
    fixes: [],
  },
  {
    version: "0.2.2",
    date: "1 December 2026",
    features: [
      "Edit existing bills: change the name, amount, day paid or budget without recreating them",
      "Partners page shows everyone's profile picture",
    ],
    improvements: [],
    fixes: [],
  },
  {
    version: "0.2.1",
    date: "1 December 2026",
    features: [
      "Partners page shows everyone on your account, including who owns it",
    ],
    improvements: [
      "Opening an edit or add form scrolls straight to it",
    ],
    fixes: [],
  },
  {
    version: "0.2.0",
    date: "1 December 2026",
    summary: "A guided start for new users, bills and income that do the maths for you, Safe to spend, a new alerts bell, phone notifications and much more.",
    features: [
      "Setup wizard for new accounts: payday, take-home pay, starter categories, monthly bills and spending limits",
      "Safe to spend on Home: what you can still spend before payday, and about how much a day",
      "Regular income such as salaries, for you and your partner, recorded automatically on payday",
      "Budgets are sized from their bills, so the total is worked out from what you actually pay",
      "Bills tab: add bills, see what's due and capture them with one click",
      "Alerts bell in the header: budgets running low or over, bills due or missed, payday and your month in review",
      "Alert settings on your profile, including the budget warning percentage and how early bill reminders come",
      "Install the app on your phone from Home or the profile menu, and get alerts as notifications",
      "Monthly history: how each pay month went, budget by budget, and what each bill cost over time",
      "Category rules that file transactions automatically, for example \"Checkers\" goes to Groceries",
      "Savings pots with a target date and the monthly amount needed to reach it",
      "Your savings balance, and how much of it isn't in a pot yet",
      "Upcoming bills on Home, by due date",
      "Partner invites work before your partner has registered, and they can join your account instead of setting up their own",
      "On a shared account, each transaction shows who added it",
      "Download my data, and delete my account, from your profile",
      "Privacy policy and terms of service",
      "Short tour of the app, offered after setup and from the user guide",
    ],
    improvements: [
      "Simpler menu: Home, Budgets and bills, Transactions, Savings and credit, and Insights",
      "Home hides empty charts until you have transactions and shows how to get started",
      "Transaction list pages through all your transactions instead of stopping at 50",
      "Saving money into savings no longer counts as income or spending",
      "Analytics works in your timezone and adds weekly and yearly budgets up correctly",
      "Billing days of the 29th to 31st fall on the last day of shorter months",
      "Error messages are shown when something can't be saved",
      "The budget category list only offers expense categories",
      "Today's date is filled in correctly just after midnight",
      "Card content wraps to fit on small screens",
      "User guide rewritten around the monthly routine",
      "Savings goals are now savings pots with a target date",
    ],
    fixes: [
      "Fixed alert switches not saving when turned off",
      "Fixed the alert count not clearing after alerts were read",
      "Fixed duplicate alerts",
      "Fixed the alerts panel being cut off on phones",
      "Fixed the savings balance not saving",
      "Fixed edited pots not letting you clear the target",
      "Fixed the upcoming bills widget always being empty",
      "Fixed recurring items being lost when partners merged accounts",
      "Fixed deleting a savings deposit or credit payment leaving its transaction behind",
      "Fixed the transactions export cutting off at 50 rows and breaking on commas",
      "Fixed quick add saving expenses as negative amounts",
      "Fixed the checking or savings choice on transactions not being saved",
      "Fixed budgets with no amount causing errors",
      "Fixed blank terms of service and privacy policy pages",
      "Security fixes so every action only ever reads or changes your own account",
    ],
  },
  {
    version: "0.1.0",
    date: "Earlier",
    features: [
      "Added Credits feature to track credit and debt payoff progress",
      "Credit pots with monthly payment setup and payoff forecast",
      "Combined Finance page with Categories, Budgets, and Transactions",
      "Budget transactions modal (click on budget cards to view transactions)",
      "Added budget editing functionality",
      "Added category editing with custom colour picker",
      "Added savings pot editing with custom colour picker",
      "Added category filter to transactions page",
      "Added configurable billing cycle day",
      "Clickable version number with release notes modal",
      "Added default budgets and categories on account creation to help new users get started",
    ],
    improvements: [
      "Mobile responsiveness improvements for FinancePage and AlertsPage",
      "Moved export functionality to transactions page",
      "Changed \"Advanced\" button to \"Add transaction\" with green styling",
      "Removed quick add transaction for cleaner UI",
      "Updated transactions to default to current billing cycle",
      "Updated analytics to use billing cycle instead of calendar month",
      "Moved User Guide to bottom of navigation list",
      "Integrated alert preferences with backend API",
      "Updated README and user guide with recent changes",
    ],
    fixes: [
      "Fixed frequent logouts bug",
      "Fixed profile switching bug",
      "Fixed transactions filter not working",
      "Fixed transaction form duplicate fields and added description",
      "Fixed transaction form structure to match original TransactionsPage layout",
      "Fixed budget card click functionality",
      "Fixed verify email flow",
      "Fixed account invite links",
      "Fixed signup timezone and dashboard save",
    ],
  },
]

export const APP_VERSION = releases[0].version

// The release notes open by themselves once after each update
const SEEN_VERSION_KEY = "bb-seen-version"

export function hasSeenReleaseNotes(): boolean {
  return localStorage.getItem(SEEN_VERSION_KEY) === APP_VERSION
}

export function markReleaseNotesSeen() {
  localStorage.setItem(SEEN_VERSION_KEY, APP_VERSION)
}
