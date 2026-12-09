import type { ReactNode } from "react"
import { Routes, Route, Navigate, useSearchParams } from "react-router-dom"
import { AuthProvider } from "./hooks"
import { TutorialProvider } from "./contexts/TutorialContext"
import { AccountProvider } from "./contexts/AccountContext"
import Layout from "./components/Layout"
import CustomDashboardPage from "./pages/CustomDashboardPage"
import PartnersPage from "./pages/PartnersPage"
import ProfilePage from "./pages/ProfilePage"
import UserGuidePage from "./pages/UserGuidePage"
import VerifyEmailPage from "./pages/VerifyEmailPage"
import FinancePage from "./pages/FinancePage"
import SavingsAndCreditPage from "./pages/SavingsAndCreditPage"
import InsightsPage from "./pages/InsightsPage"
import SetupWizardPage from "./pages/SetupWizardPage"
import PrivacyPolicyPage from "./pages/legal/PrivacyPolicyPage"
import TermsOfServicePage from "./pages/legal/TermsOfServicePage"
import { LoginForm } from "./components/auth/LoginForm"
import { RegisterForm } from "./components/auth/RegisterForm"
import { ProtectedRoute } from "./components/auth/ProtectedRoute"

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
        <Routes>
          <Route path="/login" element={<LoginForm />} />
          <Route path="/register" element={<RegisterForm />} />
          <Route path="/verify" element={<VerifyEmailPage />} />
          <Route path="/terms" element={<TermsOfServicePage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/setup" element={<Protected><SetupWizardPage /></Protected>} />
          <Route element={<AccountProvider><Layout /></AccountProvider>}>
            <Route path="/" element={<Protected><CustomDashboardPage /></Protected>} />
            <Route path="/budgets" element={<Protected><FinancePage key="budgets" section="budgets" /></Protected>} />
            <Route path="/transactions" element={<Protected><FinancePage key="transactions" section="transactions" /></Protected>} />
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
      </TutorialProvider>
    </AuthProvider>
  )
}
