import { lazy, Suspense, type ReactNode } from "react"
import { Routes, Route, Navigate, useSearchParams } from "react-router-dom"
import { AuthProvider } from "./hooks"
import { TutorialProvider } from "./contexts/TutorialContext"
import { AccountProvider } from "./contexts/AccountContext"
import { TransactionSheetProvider } from "./contexts/TransactionSheetContext"
import Layout from "./components/Layout"
import PageLoading from "./components/PageLoading"
import { LoginForm } from "./components/auth/LoginForm"
import { ProtectedRoute } from "./components/auth/ProtectedRoute"

// Each page is downloaded the first time it is opened, so a phone only loads
// the code for the screen it shows (the charts on Insights are the largest part)
const CustomDashboardPage = lazy(() => import("./pages/CustomDashboardPage"))
const PartnersPage = lazy(() => import("./pages/PartnersPage"))
const ProfilePage = lazy(() => import("./pages/ProfilePage"))
const UserGuidePage = lazy(() => import("./pages/UserGuidePage"))
const VerifyEmailPage = lazy(() => import("./pages/VerifyEmailPage"))
const BudgetsPage = lazy(() => import("./pages/BudgetsPage"))
const TransactionsPage = lazy(() => import("./pages/TransactionsPage"))
const SavingsAndCreditPage = lazy(() => import("./pages/SavingsAndCreditPage"))
const InsightsPage = lazy(() => import("./pages/InsightsPage"))
const SetupWizardPage = lazy(() => import("./pages/SetupWizardPage"))
const PrivacyPolicyPage = lazy(() => import("./pages/legal/PrivacyPolicyPage"))
const TermsOfServicePage = lazy(() => import("./pages/legal/TermsOfServicePage"))
const RegisterForm = lazy(() => import("./components/auth/RegisterForm").then((module) => ({ default: module.RegisterForm })))

function Protected({ children }: { children: ReactNode }) {
  return <ProtectedRoute>{children}</ProtectedRoute>
}

// The old combined Finance page kept its tab in ?tab=; send each tab to the
// page it now lives on
function FinanceRedirect() {
  const [searchParams] = useSearchParams()
  const tab = searchParams.get("tab")
  if (tab === "transactions") return <Navigate to="/transactions" replace />
  return <Navigate to={tab === "categories" ? "/budgets?tab=categories" : "/budgets"} replace />
}

export default function App() {
  return (
    <AuthProvider>
      <TutorialProvider>
        {/* Pages inside the layout show their own loading state so the header and tab bar stay put */}
        <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/login" element={<LoginForm />} />
          <Route path="/register" element={<RegisterForm />} />
          <Route path="/verify" element={<VerifyEmailPage />} />
          <Route path="/terms" element={<TermsOfServicePage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/setup" element={<Protected><SetupWizardPage /></Protected>} />
          <Route element={<AccountProvider><TransactionSheetProvider><Layout /></TransactionSheetProvider></AccountProvider>}>
            <Route path="/" element={<Protected><CustomDashboardPage /></Protected>} />
            <Route path="/budgets" element={<Protected><BudgetsPage /></Protected>} />
            <Route path="/transactions" element={<Protected><TransactionsPage /></Protected>} />
            <Route path="/savings" element={<Protected><SavingsAndCreditPage /></Protected>} />
            <Route path="/insights" element={<Protected><InsightsPage /></Protected>} />
            <Route path="/partners" element={<Protected><PartnersPage /></Protected>} />
            <Route path="/profile" element={<Protected><ProfilePage /></Protected>} />
            <Route path="/guide" element={<Protected><UserGuidePage /></Protected>} />

            {/* Old addresses, kept so bookmarks and links still work */}
            <Route path="/dashboard" element={<Navigate to="/" replace />} />
            <Route path="/dashboard-old" element={<Navigate to="/" replace />} />
            <Route path="/finance" element={<FinanceRedirect />} />
            <Route path="/categories" element={<Navigate to="/budgets?tab=categories" replace />} />
            <Route path="/recurring" element={<Navigate to="/budgets?tab=bills" replace />} />
            <Route path="/credits" element={<Navigate to="/savings?tab=credit" replace />} />
            <Route path="/analytics" element={<Navigate to="/insights" replace />} />
            <Route path="/alerts" element={<Navigate to="/profile#alerts" replace />} />
          </Route>
        </Routes>
        </Suspense>
      </TutorialProvider>
    </AuthProvider>
  )
}
