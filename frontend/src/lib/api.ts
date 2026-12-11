import { clearStorageTokens, getActiveStorage, getAccessToken, writeTokens } from './tokenStorage'

const API_BASE = import.meta.env.PROD 
  ? `${import.meta.env.RAILWAY_SERVICE_BUDGET_BUDDY_URL || 'https://budgetbuddy-production-b70f.up.railway.app'}/api`
  // Set VITE_API_BASE (as for auth) to run against a local backend
  : (import.meta.env.VITE_API_BASE || 'https://budgetbuddy-production-b70f.up.railway.app/api')

// Thrown when the request never reached the server (no signal, offline), as
// opposed to the server answering with an error
export class NetworkError extends Error {
  constructor() {
    super("No internet connection")
    this.name = "NetworkError"
  }
}

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error
    throw new NetworkError()
  }
}

async function request<T>(path: string, options?: RequestInit, isFormData?: boolean): Promise<T> {
  const token = getAccessToken()
  
  const headers: Record<string, string> = {}
  
  // Add authorization header if token exists
  if (token) {
    headers["Authorization"] = `Bearer ${token}`
  }

  // Only set Content-Type for non-FormData requests
  if (!isFormData) {
    headers["Content-Type"] = "application/json"
  }

  const res = await send(`${API_BASE}${path}`, {
    headers,
    ...options,
  })

  // Handle 401 Unauthorized - token expired or invalid
  if (res.status === 401) {
    // Try to refresh the token. The new tokens must be persisted back to the
    // same storage they came from - writing tokens to a different storage
    // than they came from caused another user's session to take precedence.
    const storage = getActiveStorage()
    const refreshToken = storage?.getItem('refresh_token')

    // Only clear the storage holding the session that failed to refresh so
    // another user's remembered session in this browser is left intact.
    const clearSessionTokens = () => {
      if (storage) clearStorageTokens(storage)
    }

    if (storage && refreshToken) {
      try {
        // Send the expired access token so the backend can reuse the device
        // ID and keep the existing device session alive
        const refreshHeaders: Record<string, string> = { 'Content-Type': 'application/json' }
        if (token) {
          refreshHeaders['Authorization'] = `Bearer ${token}`
        }

        const refreshResponse = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          headers: refreshHeaders,
          body: JSON.stringify({ refresh_token: refreshToken }),
        })

        if (refreshResponse.ok) {
          const refreshData = await refreshResponse.json()
          writeTokens(storage, refreshData)

          // Retry the original request with new token
          headers["Authorization"] = `Bearer ${refreshData.access_token}`
          const retryResponse = await fetch(`${API_BASE}${path}`, {
            headers,
            ...options,
          })

          if (!retryResponse.ok) {
            const body = await retryResponse.json().catch(() => null)
            throw new Error(body?.error || `Request failed: ${retryResponse.status}`)
          }

          return retryResponse.json()
        } else {
          // Refresh failed, clear this session's tokens and redirect to login
          clearSessionTokens()
          window.location.href = '/login'
          throw new Error('Session expired. Please log in again.')
        }
      } catch (error) {
        // Refresh failed, clear this session's tokens and redirect to login
        clearSessionTokens()
        window.location.href = '/login'
        throw new Error('Session expired. Please log in again.')
      }
    } else {
      // No refresh token, redirect to login
      window.location.href = '/login'
      throw new Error('Please log in to continue.')
    }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.error || `Request failed: ${res.status}`)
  }

  return res.json()
}

export function get<T>(path: string, params?: Record<string, string>): Promise<T> {
  const query = params ? "?" + new URLSearchParams(params).toString() : ""
  return request<T>(path + query)
}

export function post<T>(path: string, body: unknown, isFormData?: boolean): Promise<T> {
  if (isFormData) {
    return request<T>(path, { method: "POST", body: body as BodyInit }, true)
  }
  return request<T>(path, { method: "POST", body: JSON.stringify(body) })
}

export function patch<T>(path: string, body: unknown, isFormData?: boolean): Promise<T> {
  if (isFormData) {
    return request<T>(path, { method: "PATCH", body: body as BodyInit }, true)
  }
  return request<T>(path, { method: "PATCH", body: JSON.stringify(body) })
}

// Downloads a file from the API (for example the data export) and saves it
// with the name the server suggests
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const token = getAccessToken()
  const res = await fetch(`${API_BASE}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.error || "Could not download the file")
  }
  const disposition = res.headers.get("Content-Disposition") || ""
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] || fallbackName
  const url = URL.createObjectURL(await res.blob())
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

export function put<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: "PUT", body: JSON.stringify(body) })
}

export function del<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, body === undefined ? { method: "DELETE" } : { method: "DELETE", body: JSON.stringify(body) })
}

// Types matching the backend API response
export interface APIResponse<T> {
  data: T
  count: number
  error?: string
}

export interface User {
  id: number
  email: string
  first_name?: string
  last_name?: string
  is_active: boolean
  email_verified: boolean
  profile_picture_url?: string
  last_login?: string
  created_at: string
  updated_at: string
}

export interface Account {
  id: number
  name: string
  email: string
  currency: string
  timezone?: string
  billing_cycle_day?: number
  savings_balance?: string
  dashboard_layout?: string
  // Null until the setup wizard is completed or skipped
  onboarding_completed_at?: string | null
  created_date: string
}

export interface Category {
  id: number
  account_id: number
  name: string
  icon?: string
  colour?: string
  type: "income" | "expense"
  created_date: string
}

export interface Transaction {
  id: number
  account_id: number
  category_id?: number
  budget_id?: number
  amount: string
  type: "income" | "expense"
  description?: string
  date: string
  notes?: string
  tags?: string // JSON array of tags
  account_type?: "checking" | "savings" // Track which account the transaction is from
  recurring_transaction_id?: number
  // Set when the transaction mirrors a savings allocation or credit payment;
  // its amount can then only change from the savings or credits page
  savings_allocation_id?: number
  credit_payment_id?: number
  // Who added it; empty when recorded automatically
  created_by_user_id?: number
  category?: Category
  budget?: Budget
  created_date: string
}

export interface Budget {
  id: number
  account_id: number
  category_id: number
  name: string
  amount: string
  period: "monthly" | "weekly" | "yearly"
  start_date: string
  end_date?: string
  category?: Category
  spent?: string
  remaining?: string
  period_start?: string
  period_end?: string
  recurring_count: number
  recurring_due: number
  // Amount is the sum of the active recurring expenses and cannot be edited
  amount_from_recurring: boolean
  created_date: string
}

export interface RecurringTransaction {
  id: number
  account_id: number
  // Bills only; income has no budget
  budget_id?: number
  category_id?: number
  amount: string
  type: "income" | "expense"
  description: string
  notes?: string
  due_day?: number
  is_active: boolean
  budget?: Budget
  category?: Category
  triggered_this_period: boolean
  triggered_transaction?: Transaction
  // Income only: whose income it is
  earner_user_id?: number
  // When it is paid in the current billing cycle, if it has a day paid
  pay_date?: string
  created_date: string
}

export interface AccountMember {
  id: number
  first_name?: string
  last_name?: string
  email: string
  // Created the account, or took it over
  is_owner: boolean
  profile_picture_url?: string
}

export interface SafeToSpend {
  amount: string
  income_received: string
  spent: string
  set_aside: string
  per_day: string
  days_left: number
  cycle_start: string
  next_cycle_start: string
  expected_income: { description: string; amount: string; pay_date: string }[]
}

export interface TriggerRecurringResult {
  created: Transaction[]
  skipped: RecurringTransaction[]
}

export interface DashboardSummary {
  total_income: string
  total_expenses: string
  balance: string
  recent_transactions: Transaction[]
  top_categories: { category_id: number; category_name: string; total: string }[]
}

// Account API
export const accountsApi = {
  list: () => get<APIResponse<Account[]>>("/accounts"),
  get: (id: number) => get<APIResponse<Account[]>>("/accounts", { id: String(id) }),
  create: (data: { name: string; email: string; currency?: string }) =>
    post<APIResponse<Account>>("/accounts", data),
  update: (id: number, data: Partial<Account>) =>
    patch<APIResponse<Account>>(`/accounts/${id}`, data),
  // Get the authenticated user's account
  getMyAccount: () => get<APIResponse<Account[]>>("/accounts/my"),
  // People who share the account (owner and partners)
  members: () => get<APIResponse<AccountMember[]>>("/accounts/members"),
}

export interface OnboardingRequest {
  billing_cycle_day: number
  categories: { name: string; type: "income" | "expense"; colour?: string; limit?: string }[]
  bills: { description: string; amount: string; due_day?: number; category: string }[]
  // Take-home pay, paid on the billing day
  income?: { amount: string; already_paid: boolean }
}

// Onboarding API - saves the setup wizard; empty lists skip setup
export const onboardingApi = {
  complete: (data: OnboardingRequest) =>
    post<APIResponse<{ categories: number; bills: number }>>("/onboarding", data),
}

export interface CategoryRule {
  id: number
  pattern: string
  category_id: number
  category?: Category
}

// Rules that categorise transactions by their description
export const categoryRulesApi = {
  list: () => get<APIResponse<CategoryRule[]>>("/category-rules"),
  create: (data: { pattern: string; category_id: number }) => post<APIResponse<CategoryRule>>("/category-rules", data),
  delete: (id: number) => del<APIResponse<null>>(`/category-rules/${id}`),
  // Files existing uncategorised transactions that match a rule
  apply: () => post<APIResponse<{ categorised: number }>>("/category-rules/apply", {}),
}

export interface CycleHistory {
  cycle_start: string
  // Last day of the cycle
  cycle_end: string
  income: string
  spent: string
  budgets: { budget_id: number; name: string; planned: string; spent: string }[]
  bills: { recurring_id: number; description: string; amount: string }[]
}

// Past pay months, newest first
export const historyApi = {
  list: (months: number) => get<APIResponse<CycleHistory[]>>("/analytics/history", { months: String(months) }),
}

// Dashboard Layout API
export const dashboardLayoutsApi = {
  get: () => get<APIResponse<DashboardLayout>>("/dashboard/layout"),
  save: (layout: string, name: string = "Main Dashboard") =>
    post<APIResponse<DashboardLayout>>("/dashboard/layout", { name, layout }),
}


// Category API
export const categoriesApi = {
  list: (accountID: number, type?: string) => {
    const params: Record<string, string> = { account_id: String(accountID) }
    if (type) params.type = type
    return get<APIResponse<Category[]>>("/categories", params)
  },
  create: (data: { account_id: number; name: string; type: string; icon?: string; colour?: string }) =>
    post<APIResponse<Category>>("/categories", data),
  update: (id: number, data: Partial<Category>) =>
    patch<APIResponse<Category>>(`/categories/${id}`, data),
  delete: (id: number) => del<APIResponse<null>>(`/categories/${id}`),
}

export interface NewTransaction {
  // Ignored by the API, which always uses the signed-in user's account
  account_id?: number
  category_id?: number
  budget_id?: number
  amount: string
  type: "income" | "expense"
  description?: string
  date: string
  notes?: string
  tags?: string
  account_type?: "checking" | "savings"
}

// A statement line to import: a plain transaction, a bill's capture or money
// moved into or out of a savings pot
export interface ImportTransaction extends NewTransaction {
  recurring_transaction_id?: number
  savings_pot_id?: number
}

// Transaction API
export const transactionsApi = {
  list: (accountID: number, params?: Record<string, string>) =>
    get<APIResponse<Transaction[]>>("/transactions", { account_id: String(accountID), ...params }),
  getBySavingsPot: (savingsPotID: number) =>
    get<APIResponse<Transaction[]>>("/transactions/by-savings-pot", { savings_pot_id: String(savingsPotID) }),
  getByCreditPot: (creditPotID: number) =>
    get<APIResponse<Transaction[]>>("/transactions/by-credit-pot", { credit_pot_id: String(creditPotID) }),
  create: (data: NewTransaction) => post<APIResponse<Transaction>>("/transactions", data),
  update: (id: number, data: Partial<Transaction>) =>
    patch<APIResponse<Transaction>>(`/transactions/${id}`, data),
  delete: (id: number) => del<APIResponse<null>>(`/transactions/${id}`),
  // Brings back a deleted transaction, for the Undo button after deleting
  restore: (id: number) => post<APIResponse<null>>(`/transactions/${id}/restore`, {}),
  // Adds the rows of a bank statement, all or none
  import: (transactions: ImportTransaction[]) =>
    post<APIResponse<{ imported: number }>>("/transactions/import", { transactions }),
}

// Budget API
export const budgetsApi = {
  list: (accountID: number) =>
    get<APIResponse<Budget[]>>("/budgets", { account_id: String(accountID) }),
  create: (data: {
    account_id: number
    category_id: number
    name: string
    amount: string
    period: string
    start_date: string
    end_date?: string
  }) => post<APIResponse<Budget>>("/budgets", data),
  update: (id: number, data: Partial<Budget>) =>
    patch<APIResponse<Budget>>(`/budgets/${id}`, data),
  delete: (id: number) => del<APIResponse<null>>(`/budgets/${id}`),
  // Transactions counted against the budget in its current period
  transactions: (id: number) => get<APIResponse<Transaction[]>>(`/budgets/${id}/transactions`),
  // Create this period's transactions for every recurring item not yet captured
  triggerRecurring: (id: number, date?: string) =>
    post<APIResponse<TriggerRecurringResult>>(`/budgets/${id}/trigger-recurring`, date ? { date } : {}),
}

// Recurring transaction API
export const recurringApi = {
  list: (params?: { budget_id?: number; active_only?: boolean }) => {
    const query: Record<string, string> = {}
    if (params?.budget_id) query.budget_id = String(params.budget_id)
    if (params?.active_only) query.active_only = "true"
    return get<APIResponse<RecurringTransaction[]>>("/recurring-transactions", query)
  },
  create: (data: {
    budget_id?: number
    category_id?: number
    amount: string
    type: "income" | "expense"
    description: string
    notes?: string
    due_day?: number
    earner_user_id?: number
    // Income only: record this month's payment now
    record_this_month?: boolean
  }) => post<APIResponse<RecurringTransaction>>("/recurring-transactions", data),
  update: (id: number, data: Partial<Omit<RecurringTransaction, "id" | "budget" | "category">>) =>
    patch<APIResponse<RecurringTransaction>>(`/recurring-transactions/${id}`, data),
  delete: (id: number) => del<APIResponse<null>>(`/recurring-transactions/${id}`),
  // amount captures a bill that varies at this month's amount instead of its own
  trigger: (id: number, options?: { date?: string; force?: boolean; amount?: string }) =>
    post<APIResponse<TriggerRecurringResult>>(`/recurring-transactions/${id}/trigger`, options || {}),
}

// Savings types
export interface SavingsPot {
  id: number
  account_id: number
  name: string
  icon?: string
  colour?: string
  target?: string
  contribution?: string
  contribution_period?: string
  // Save the target by this date (YYYY-MM-DD)
  target_date?: string
  allocated?: string
  // How much to put in each month to reach the target by its date
  monthly_needed?: string
  created_date: string
}

export interface PotForecast {
  pot_id: number
  pot_name: string
  allocated: string
  target?: string
  contribution?: string
  contribution_period?: string
  months_to_target?: number
  target_date?: string
  projections: string[]
}

export interface ForecastResponse {
  pots: PotForecast[]
  total_monthly: string
  projected_total_3mo: string
  projected_total_6mo: string
  projected_total_12mo: string
}

export interface SavingsAllocation {
  id: number
  account_id: number
  savings_pot_id: number
  amount: string
  notes?: string
  savings_pot?: SavingsPot
  created_date: string
}

export interface SavingsSummary {
  savings_balance: string | null
  total_allocated: string
  // Balance minus what's in pots; null until a balance has been entered
  unallocated: string | null
  pots: SavingsPot[]
}

// Tag types
export interface TagStats {
  tag: string
  count: number
  total_amount: string
}

export interface PopularTag {
  tag: string
  count: number
  category: string
}

// Alert types
export type AlertSeverity = "info" | "warning" | "critical"

export interface Alert {
  id: number
  account_id: number
  type: "budget_low" | "budget_over" | "bill_due" | "bill_missed" | "payday" | "month_review"
  title: string
  message: string
  severity: AlertSeverity
  is_read: boolean
  expires_at?: string
  reference_id?: number
  // Page the alert opens
  link?: string
  created_date: string
}

export type AlertSettingType = "budgets" | "bills" | "payday" | "month_review"

export interface AlertSetting {
  type: AlertSettingType
  enabled: boolean
  // Percentage of the budget used (budgets) or days before the due day (bills)
  threshold?: number
}

// Dashboard widget types
export interface Widget {
  id: string
  type: string
  title: string
  size: string
  position: { x: number; y: number; w: number; h: number }
  config?: string
  is_visible: boolean
  updated_at: string
}

export interface DashboardLayout {
  id: number
  user_id: number
  account_id: number
  name: string
  is_active: boolean
  layout: string // JSON string of widgets
  created_date: string
  modified_date: string
}

export interface WidgetDefinition {
  type: string
  name: string
  description: string
  default_size: string
  available_sizes: string[]
  min_size: string
  max_size: string
  configurable: boolean
}

// Savings API
export const savingsApi = {
  summary: (accountID: number) =>
    get<APIResponse<SavingsSummary>>("/savings/summary", { account_id: String(accountID) }),
  listPots: (accountID: number) =>
    get<APIResponse<SavingsPot[]>>("/savings/pots", { account_id: String(accountID) }),
  createPot: (data: { account_id: number; name: string; icon?: string; colour?: string; target?: string; contribution?: string; contribution_period?: string; target_date?: string }) =>
    post<APIResponse<SavingsPot>>("/savings/pots", data),
  // Send "" to clear target, contribution, contribution_period or target_date
  updatePot: (id: number, data: Partial<SavingsPot>) =>
    patch<APIResponse<SavingsPot>>(`/savings/pots/${id}`, data),
  deletePot: (id: number) => del<APIResponse<null>>(`/savings/pots/${id}`),
  listAllocations: (accountID: number, potID?: number) => {
    const params: Record<string, string> = { account_id: String(accountID) }
    if (potID) params.savings_pot_id = String(potID)
    return get<APIResponse<SavingsAllocation[]>>("/savings/allocations", params)
  },
  createAllocation: (data: { account_id: number; savings_pot_id: number; amount: string; notes?: string }) =>
    post<APIResponse<SavingsAllocation>>("/savings/allocations", data),
  deleteAllocation: (id: number) => del<APIResponse<null>>(`/savings/allocations/${id}`),
  updateBalance: (accountID: number, savingsBalance: string) =>
    post<APIResponse<Account>>(`/savings/balance?account_id=${accountID}`, { savings_balance: savingsBalance }),
  forecast: (accountID: number) =>
    get<APIResponse<ForecastResponse>>("/savings/forecast", { account_id: String(accountID) }),
}

// Credits types
export interface CreditPot {
  id: number
  account_id: number
  name: string
  icon?: string
  colour?: string
  total_payable: string
  monthly_payment?: string
  payment_period?: string
  interest_rate?: string
  interest_period?: string
  paid?: string
  created_date: string
}

export interface CreditPayment {
  id: number
  account_id: number
  credit_pot_id: number
  amount: string
  notes?: string
  credit_pot?: CreditPot
  created_date: string
}

export interface CreditPotForecast {
  pot_id: number
  pot_name: string
  total_payable: string
  paid: string
  remaining: string
  monthly_payment?: string
  payment_period?: string
  months_to_payoff?: number
  payoff_date?: string
  projections: string[]
}

export interface CreditForecastResponse {
  pots: CreditPotForecast[]
  total_monthly: string
  projected_total_3mo: string
  projected_total_6mo: string
  projected_total_12mo: string
}

export interface CreditSummary {
  total_payable: string
  total_paid: string
  remaining: string
  pots: CreditPot[]
}

// Credits API
export const creditsApi = {
  summary: (accountID: number) =>
    get<APIResponse<CreditSummary>>("/credits/summary", { account_id: String(accountID) }),
  listPots: (accountID: number) =>
    get<APIResponse<CreditPot[]>>("/credits/pots", { account_id: String(accountID) }),
  createPot: (data: { account_id: number; name: string; icon?: string; colour?: string; total_payable: string; monthly_payment?: string; payment_period?: string; interest_rate?: string; interest_period?: string }) =>
    post<APIResponse<CreditPot>>("/credits/pots", data),
  updatePot: (id: number, data: Partial<CreditPot>) =>
    patch<APIResponse<CreditPot>>(`/credits/pots/${id}`, data),
  deletePot: (id: number) => del<APIResponse<null>>(`/credits/pots/${id}`),
  listPayments: (accountID: number, potID?: number) => {
    const params: Record<string, string> = { account_id: String(accountID) }
    if (potID) params.credit_pot_id = String(potID)
    return get<APIResponse<CreditPayment[]>>("/credits/payments", params)
  },
  createPayment: (data: { account_id: number; credit_pot_id: number; amount: string; notes?: string }) =>
    post<APIResponse<CreditPayment>>("/credits/payments", data),
  deletePayment: (id: number) => del<APIResponse<null>>(`/credits/payments/${id}`),
  forecast: (accountID: number) =>
    get<APIResponse<CreditForecastResponse>>("/credits/forecast", { account_id: String(accountID) }),
}

// Tags API
export const tagsApi = {
  stats: (accountID: number) =>
    get<APIResponse<TagStats[]>>("/tags/stats", { account_id: String(accountID) }),
  popular: (accountID: number) =>
    get<APIResponse<PopularTag[]>>("/tags/popular", { account_id: String(accountID) }),
}

// Alerts API
export const alertsApi = {
  // Also raises any alerts that have become due
  list: (options?: { unreadOnly?: boolean; limit?: number }) => {
    const params: Record<string, string> = {}
    if (options?.unreadOnly) params.unread_only = "true"
    if (options?.limit) params.limit = String(options.limit)
    return get<APIResponse<Alert[]>>("/alerts", params)
  },
  unreadCount: () => get<APIResponse<{ unread: number }>>("/alerts/unread-count"),
  markAsRead: (alertID: number) => post<APIResponse<null>>(`/alerts/${alertID}/read`, {}),
  markAllAsRead: () => post<APIResponse<null>>("/alerts/read-all", {}),
  dismiss: (alertID: number) => del<APIResponse<null>>(`/alerts/${alertID}`),
  // Dismiss every alert
  clearAll: () => post<APIResponse<null>>("/alerts/clear", {}),
  getSettings: () => get<APIResponse<AlertSetting[]>>("/alerts/settings"),
  saveSetting: (type: AlertSettingType, data: { enabled: boolean; threshold?: number }) =>
    put<APIResponse<AlertSetting>>(`/alerts/settings/${type}`, data),
}

// Dashboard API
export const dashboardApi = {
  // Money left to spend before payday after setting aside budgets and bills
  safeToSpend: () => get<APIResponse<SafeToSpend>>("/dashboard/safe-to-spend"),
  summary: (_accountID: number, dateFrom?: string, dateTo?: string) => {
    const params: Record<string, string> = {}
    if (dateFrom) params.date_from = dateFrom
    if (dateTo) params.date_to = dateTo
    return get<APIResponse<DashboardSummary>>("/dashboard/summary", params)
  },
  getLayout: (_accountID: number) => get<APIResponse<DashboardLayout>>("/dashboard/layout"),
  saveLayout: (data: { name?: string; layout: string }) =>
    post<APIResponse<DashboardLayout>>("/dashboard/layout", data),
  getAvailableWidgets: () =>
    get<APIResponse<WidgetDefinition[]>>("/dashboard/widgets"),
  getWidgetData: (accountID: number, widgetType: string) =>
    get<APIResponse<any>>("/dashboard/widget-data", { account_id: String(accountID), widget_type: widgetType }),
}

// =====================================================================
// Account Merge API
// =====================================================================

export interface AccountMergeToken {
  id: number
  from_user_id: number
  from_email: string
  // Empty until accepted when the partner had not registered yet
  to_user_id?: number | null
  to_email: string
  token: string
  status: "pending" | "accepted" | "expired"
  expires_at: string
  accepted_at?: string | null
  created_at: string
}

export interface CreateAccountMergeRequest {
  partner_email: string
}

export interface AcceptAccountMergeRequest {
  token: string
}

// Auth API
export const authApi = {
  register: (data: { email: string; password: string; first_name?: string; last_name?: string; timezone?: string }) =>
    post<{ user: User; access_token: string; refresh_token: string; token_type: string; expires_in: number }>("/auth/register", data),
  login: (data: { email: string; password: string }) =>
    post<{ user: User; access_token: string; refresh_token: string; token_type: string; expires_in: number }>("/auth/login", data),
  refresh: (data: { refresh_token: string }) =>
    post<APIResponse<{ access_token: string; refresh_token: string }>>("/auth/refresh", data),
  getProfile: () => get<APIResponse<User>>("/auth/me"),
  updateProfilePicture: (data: FormData) =>
    post<APIResponse<{ profile_picture_url: string }>>("/auth/profile-picture", data, true),
  logout: () => request<{ message: string }>('/auth/logout', { method: 'POST' }),
  // Permanently deletes the signed-in user; the password is asked for again
  deleteAccount: (password: string) =>
    request<APIResponse<{ deleted_accounts: number; left_accounts: number }>>('/auth/account', {
      method: 'DELETE',
      body: JSON.stringify({ password }),
    }),
  listDevices: () => request<any[]>('/auth/devices'),
  revokeDevice: (deviceId: string) => request<{ message: string }>(`/auth/devices?device_id=${deviceId}`, { method: 'DELETE' }),
  updateProfile: (data: { email: string; first_name?: string; last_name?: string }) =>
    request<any>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  sendVerificationEmail: () => request<{ message: string; verification_token?: string }>('/auth/verify-email/send', {
    method: 'POST',
  }),
  verifyEmail: (data: { token: string }) =>
    request<{ message: string }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
}

export const accountMergeApi = {
  create: (data: CreateAccountMergeRequest) =>
    post<APIResponse<AccountMergeToken>>("/account-merge/create", data),
  accept: (data: AcceptAccountMergeRequest) =>
    post<APIResponse<{ message: string }>>("/account-merge/accept", data),
  getPending: () => get<APIResponse<AccountMergeToken[]>>("/account-merge/pending"),
}
