# Bêre Bietjie

A full-stack budgeting application built with **Go** (chi + bun ORM) and **React** (Vite + TailwindCSS).

## Project structure

```
budgetBuddy/
├── core/
│   ├── api_endpoints.go        # Route definitions
│   ├── context/                # DB connection management
│   ├── db/                     # Database queries (db_*.go)
│   ├── functions/              # Business logic by domain
│   │   ├── accounts/
│   │   ├── budgets/
│   │   ├── categories/
│   │   ├── dashboard/
│   │   └── transactions/
│   └── helpers/                # Shared HTTP helpers
├── utils/types/                # Type definitions (types_*.go)
├── backend/migrations/         # SQL migration files
├── main.go                     # Entrypoint
├── go.mod
├── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/             # Reusable UI components
│   │   ├── lib/                    # API client & utilities
│   │   ├── pages/                  # Page components
│   │   ├── App.tsx                 # Router setup
│   │   └── main.tsx                # Entrypoint
│   ├── package.json
│   └── vite.config.ts
└── README.md
```

## Prerequisites

- **Go** 1.23+
- **Node.js** 20+
- **PostgreSQL** 14+

## Getting started

### 1. Set up the database

Create a PostgreSQL database and run the migration:

```bash
createdb budget_buddy
psql -d budget_buddy -f backend/migrations/001_initial_schema.sql
```

### 2. Configure the backend

```bash
cp .env.example .env
# Edit .env with your database credentials
```

### 3. Start the backend

```bash
go run main.go
```

The API will be available at `http://localhost:8080`.

### 4. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

The UI will be available at `http://localhost:5173`. API requests are proxied to the backend automatically.

## API endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/accounts` | List accounts |
| `POST` | `/api/accounts` | Create account |
| `PATCH` | `/api/accounts/:id` | Update account |
| `GET` | `/api/categories` | List categories |
| `POST` | `/api/categories` | Create category |
| `PATCH` | `/api/categories/:id` | Update category |
| `DELETE` | `/api/categories/:id` | Delete category |
| `GET` | `/api/transactions` | List transactions |
| `POST` | `/api/transactions` | Create transaction |
| `PATCH` | `/api/transactions/:id` | Update transaction |
| `DELETE` | `/api/transactions/:id` | Delete transaction |
| `GET` | `/api/budgets` | List budgets |
| `POST` | `/api/budgets` | Create budget |
| `PATCH` | `/api/budgets/:id` | Update budget |
| `DELETE` | `/api/budgets/:id` | Delete budget |
| `GET` | `/api/budgets/:id/transactions` | Transactions counted against the budget this period |
| `POST` | `/api/budgets/:id/trigger-recurring` | Capture all recurring items still due this period |
| `GET` | `/api/recurring-transactions` | List bills and recurring income (`budget_id`, `active_only` filters) |
| `POST` | `/api/recurring-transactions` | Create a bill (`type: expense`, needs `budget_id`) or recurring income (`type: income`, needs an income `category_id` and `due_day`) |
| `PATCH` | `/api/recurring-transactions/:id` | Update recurring template |
| `DELETE` | `/api/recurring-transactions/:id` | Delete recurring template |
| `POST` | `/api/recurring-transactions/:id/trigger` | Capture this period's transaction for one template |
| `GET` | `/api/dashboard/summary` | Dashboard summary |
| `GET` | `/api/alerts` | Alerts, newest first (raises any that are due first; `unread_only`, `limit`) |
| `GET` | `/api/alerts/unread-count` | Number shown on the bell |
| `POST` | `/api/alerts/{id}/read` | Mark one alert as read |
| `POST` | `/api/alerts/read-all` | Mark every alert as read |
| `DELETE` | `/api/alerts/{id}` | Dismiss an alert |
| `POST` | `/api/alerts/clear` | Dismiss every alert |
| `GET` | `/api/alerts/settings` | Alert settings, with defaults filled in |
| `PUT` | `/api/alerts/settings/{type}` | Save one setting (`budgets`, `bills`, `payday`, `month_review`) |
| `GET` | `/api/dashboard/safe-to-spend` | Money left to spend before payday after budgets and bills |
| `GET` | `/api/accounts/members` | People who share the account (owner and partners) |
| `POST` | `/api/onboarding` | Save the setup wizard (payday, categories, bills, limits); empty lists skip setup |

All list endpoints require `account_id` as a query parameter.

## Architecture

The backend follows the same patterns as the ShipLogic backend:

- **API-first** — routes defined centrally in `api_endpoints.go`
- **Handler naming** — `{METHOD}{Resource}` (e.g. `GETTransactions`, `POSTBudget`)
- **bun ORM** — for all database queries and relations
- **Domain-organised functions** — each domain (transactions, budgets, etc.) in its own package
- **DB layer** — `core/db/db_*.go` files with query functions
- **Types** — `utils/types/types_*.go` files with struct definitions
- **Soft deletes** — records are never hard-deleted; `deleted_date` is set instead

## Budgets and recurring transactions

A budget's `spent` amount for the current period counts expense transactions that are either
explicitly linked to it (`transactions.budget_id`) or unlinked but in the budget's category. A
transaction linked to a different budget is never counted, even if it shares the category. The
`/api/budgets/:id/transactions` endpoint uses the same rule and period window, so the list shown
when clicking a budget card always reconciles with its progress bar.

Recurring transactions are templates stored against a budget. They are never created automatically:
the budget card shows how many are still due this period and triggering one (or all) inserts a real
transaction with `budget_id` and `recurring_transaction_id` set. A template counts as captured for
the period when such a transaction exists inside the budget's current period window.

A budget's `amount` is calculated from its recurring items rather than guessed: whenever a recurring
item is created, updated, moved or deleted, the budget amount is overwritten with the sum of its
active recurring expenses (income items and paused items are excluded). While a budget has active
recurring expenses, `amount_from_recurring` is `true` and any manually supplied amount on
`PATCH /api/budgets/:id` is ignored. A budget without recurring expenses keeps its manual amount.

## Recurring income

Recurring income (a salary, a partner's salary, rent received) has no budget. It needs an income
category and a pay day, and can name its earner on a shared account. On its pay day each month it is
recorded as an income transaction automatically, by an hourly job in `main.go` and again whenever
Safe to spend is loaded. Recording is idempotent per item and billing cycle (an advisory lock plus a
check for an existing payment), and a payment the user deleted is not added back. Pay days before
the income was added are skipped; `record_this_month` on create records the current month when its
pay day has already passed.

## Safe to spend

`GET /api/dashboard/safe-to-spend` returns income received this billing cycle, minus spending this
cycle, minus what is set aside: what is left in each active budget (bills still due included).
Weekly budgets add a week's amount for every week left in the cycle; yearly budgets count at most a
month's share. Savings transfers are ignored. Income that is expected but not yet received is listed
but not counted. The amount is also given per day until the next payday.

## Alerts

Alerts are shown in the bell in the header; their settings are on the Profile page. There are four
settings, each on by default:

| Setting | Alerts | Threshold |
|---------|--------|-----------|
| `budgets` | `budget_low` when a budget passes the threshold this period, `budget_over` when it is overspent | Percentage used, 50-100 (default 80) |
| `bills` | `bill_due` before a bill's due day, `bill_missed` once the day passes without it being captured | Days ahead, 0-14 (default 3) |
| `payday` | `payday` when recurring income is recorded, with Safe to spend | - |
| `month_review` | `month_review` in the first days of a cycle, summarising the one that ended | - |

Alerts are raised by the hourly job and whenever the alert list is opened. Each event has a dedupe
key that is unique per account (for example `budget_low:12:2026-11-25`), so generating repeatedly
never duplicates an alert. Capturing a bill marks its bill alerts as read, a bill reminder expires
after its due day, and dismissing an alert hides it without letting it come back. Settings are saved
with an upsert, so switching one off is stored. The bell polls the unread count every minute and
on window focus, and marking alerts as read updates the badge straight away.

## Deleting an account

`DELETE /api/auth/account` (body: `password`) permanently deletes the signed-in user after checking
their password again. In one database transaction:

- an account only they use is deleted with all its data, from the known data tables in foreign-key
  order and then any other table with an `account_id` column;
- on a shared account they are removed from `user_ids` (ownership passes to a partner if they owned
  it) and their partner keeps the data; income they earned keeps its amount but loses the earner;
- their sessions, tokens, layouts and anything else with a `user_id`, and invites to or from them,
  are deleted, then the user.

If anything fails, nothing is deleted. Their profile pictures are then removed from Cloudinary (a
failure there is logged, not shown). The privacy policy describes this, so update it with any change.

## Phone notifications

The app is installable (manifest and service worker in `frontend/public`). New alerts are also sent as
push notifications to devices that turned them on under Profile, Alerts, Notifications on this device.
This needs a VAPID key pair in the backend's environment: run `go run ./cmd/vapidkeys` once and add
`VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` to Railway (optionally `VAPID_SUBJECT`, a `mailto:`
contact). Never commit the private key; changing the keys means every device has to turn
notifications on again. Without the keys the option is hidden. On iPhone and iPad, notifications
only work once the app has been added to the Home Screen.

## Savings, rules, history and data export

- **Savings balance:** what is actually in the user's savings account (`POST /api/savings/balance`).
  Unallocated is that balance minus what is in pots, and is empty until a balance is entered. Pots can
  have a target date; `monthly_needed` spreads what is left over the months until then. Savings goals
  were folded into pots by migration `030`.
- **Category rules** (`/api/category-rules`): "description contains X" files a transaction under a
  category. Rules apply to new transactions added without a category, longest pattern first and only
  to the category's type; `POST /api/category-rules/apply` files existing uncategorised ones.
- **History** (`GET /api/analytics/history?months=6`): per billing cycle, income, spending, each
  budget's spending against its current amount, and what each bill cost.
- **Download my data** (`GET /api/auth/export`): a ZIP with a CSV per table that holds the user's or
  account's data, plus `data.json`. Password hashes, tokens and notification keys are left out.

## Partner invites

A partner can be invited by email before they have registered; the reply is the same either way, so
invites cannot be used to find out who has an account. The invite link survives logging in or
registering, and a new user with a pending invite is offered "Join their account" instead of the
setup wizard, so their account does not start with a duplicate set of categories.

## New users and navigation

New accounts have no `onboarding_completed_at` and are sent to the setup wizard at `/setup`. It asks
for the payday (billing day), lets the user pick starter categories, enter their fixed monthly bills
and set limits for everyday spending, then saves it all in one call to `POST /api/onboarding`. Each
expense category with bills becomes a monthly budget sized from its bills; one with only a limit
becomes a budget of that amount. Skipping setup records the payday and nothing else. Accounts that
already held data were marked as onboarded by migration `027`.

The sidebar is kept to the monthly routine: Home, Budgets and bills (budgets, bills and categories
tabs), Transactions, Savings and credit, and Insights (analytics). Alerts are in the bell in the header. Profile, Partners and
the user guide are in the profile menu. Tabs live in the URL (`?tab=bills`), and the old addresses
(`/finance`, `/recurring`, `/credits`, `/analytics`, `/alerts`, ...) redirect to their new place.
The dashboard hides its charts until the account has a transaction.

## Money totals and billing cycles

- Every endpoint acts on the signed-in user's account. Any `account_id` sent in a request body is
  ignored, and linked records (categories, budgets, savings pots, credit pots, goals) must belong
  to that account.
- Moving money into or out of savings is a transfer, not income or spending. Transactions created
  for savings allocations are left out of income, expense and spending totals on the dashboard,
  analytics and alerts. Credit payments are real spending and are counted.
- A savings allocation or credit payment and its transaction are saved and deleted together.
- Billing cycles run from the account's billing day in the account's timezone. A billing day of
  29-31 falls on the last day of shorter months (see `core/db/db_cycles.go`). Analytics converts
  weekly and yearly budgets to a monthly amount before adding them up.
