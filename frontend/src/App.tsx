import { Routes, Route, Navigate } from "react-router-dom"
import { AuthProvider } from "./hooks"
import { TutorialProvider } from "./contexts/TutorialContext"
import Layout from "./components/Layout"
import CustomDashboardPage from "./pages/CustomDashboardPage"
import SavingsPage from "./pages/SavingsPage"
import CreditsPage from "./pages/CreditsPage"
import AnalyticsPage from "./pages/AnalyticsPage"
import AlertsPage from "./pages/AlertsPage"
import PartnersPage from "./pages/PartnersPage"
import ProfilePage from "./pages/ProfilePage"
import UserGuidePage from "./pages/UserGuidePage"
import VerifyEmailPage from "./pages/VerifyEmailPage"
import FinancePage from "./pages/FinancePage"
import RecurringPage from "./pages/RecurringPage"
import { LoginForm } from "./components/auth/LoginForm"
import { RegisterForm } from "./components/auth/RegisterForm"
import { ProtectedRoute } from "./components/auth/ProtectedRoute"

export default function App() {
  return (
    <AuthProvider>
      <TutorialProvider>
        <Routes>
          <Route path="/login" element={<LoginForm />} />
          <Route path="/register" element={<RegisterForm />} />
          <Route path="/verify" element={<VerifyEmailPage />} />
          <Route element={<Layout />}>
            <Route path="/" element={
              <ProtectedRoute>
                <CustomDashboardPage />
              </ProtectedRoute>
            } />
            <Route path="/dashboard" element={
              <ProtectedRoute>
                <CustomDashboardPage />
              </ProtectedRoute>
            } />
            <Route path="/dashboard-old" element={<Navigate to="/" replace />} />
            <Route path="/transactions" element={<Navigate to="/finance?tab=transactions" replace />} />
            <Route path="/budgets" element={<Navigate to="/finance?tab=budgets" replace />} />
            <Route path="/savings" element={
              <ProtectedRoute>
                <SavingsPage />
              </ProtectedRoute>
            } />
            <Route path="/credits" element={
              <ProtectedRoute>
                <CreditsPage />
              </ProtectedRoute>
            } />
            <Route path="/categories" element={<Navigate to="/finance?tab=categories" replace />} />
            <Route path="/analytics" element={
              <ProtectedRoute>
                <AnalyticsPage />
              </ProtectedRoute>
            } />
            <Route path="/alerts" element={
              <ProtectedRoute>
                <AlertsPage />
              </ProtectedRoute>
            } />
            <Route path="/partners" element={
              <ProtectedRoute>
                <PartnersPage />
              </ProtectedRoute>
            } />
            <Route path="/profile" element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            } />
            <Route path="/guide" element={
              <ProtectedRoute>
                <UserGuidePage />
              </ProtectedRoute>
            } />
            <Route path="/finance" element={
              <ProtectedRoute>
                <FinancePage />
              </ProtectedRoute>
            } />
            <Route path="/recurring" element={
              <ProtectedRoute>
                <RecurringPage />
              </ProtectedRoute>
            } />
        </Route>
      </Routes>
    </TutorialProvider>
    </AuthProvider>
  )
}
