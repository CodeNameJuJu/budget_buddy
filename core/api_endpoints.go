package core

import (
	"time"

	"github.com/CodeNameJuJu/budget_buddy/core/functions"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/account_merge"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/accounts"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/alerts"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/analytics"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/budgets"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/categories"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/category_rules"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/credits"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/dashboard"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/onboarding"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/push"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/recurring"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/savings"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/tags"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/transactions"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/httprate"
)

func RegisterRoutes(r chi.Router) {
	// Initialize handlers
	authHandler := auth.NewAuthHandler()
	accountMergeHandler := account_merge.NewAccountMergeHandler()

	r.Route("/api", func(r chi.Router) {
		/* ----------- HEALTH ----------- */
		r.Get("/health", functions.HealthCheck)

		/* ----------- AUTH ----------- */
		r.Route("/auth", func(r chi.Router) {
			// Strict limit on credential endpoints to slow brute-force attempts
			strictLimit := httprate.LimitByIP(10, 1*time.Minute)
			r.With(strictLimit).Post("/register", authHandler.Register)
			r.With(strictLimit).Post("/login", authHandler.Login)
			r.With(httprate.LimitByIP(30, 1*time.Minute)).Post("/refresh", authHandler.RefreshToken)
			r.With(strictLimit).Post("/verify-email", authHandler.VerifyEmail)

			// Protected routes
			r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
				r.Post("/logout", authHandler.Logout)
				r.Get("/profile", authHandler.GetProfile)
				r.Patch("/profile", authHandler.UpdateProfile)
				r.Post("/change-password", authHandler.ChangePassword)
				r.Post("/verify-email/send", authHandler.SendVerificationEmail)
				r.Get("/devices", authHandler.ListDevices)
				r.Delete("/devices", authHandler.RevokeDevice)
				r.Post("/profile-picture", authHandler.POSTProfilePicture)
				r.Delete("/account", authHandler.DeleteAccount)
				r.Get("/export", authHandler.ExportData)
			})
		})

		/* ----------- ACCOUNT MERGE ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Post("/account-merge/create", accountMergeHandler.CreateMergeToken)
			r.Post("/account-merge/accept", accountMergeHandler.AcceptMerge)
			r.Get("/account-merge/pending", accountMergeHandler.GetPendingMergeTokens)
		})

		/* ----------- ACCOUNTS ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Get("/accounts", accounts.GETAccount)
			r.Get("/accounts/my", accounts.GETMyAccount)
			r.Get("/accounts/members", accounts.GETAccountMembers)
			r.Get("/accounts/{id}", accounts.GETAccount)
			r.Post("/accounts", accounts.POSTAccount)
			r.Patch("/accounts/{id}", accounts.PATCHAccount)
		})

		/* ----------- ONBOARDING ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Post("/onboarding", onboarding.POSTOnboarding)
		})

		/* ----------- CATEGORIES ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Get("/categories", categories.GETCategories)
			r.Get("/categories/{id}", categories.GETCategories)
			r.Post("/categories", categories.POSTCategory)
			r.Patch("/categories/{id}", categories.PATCHCategory)
			r.Delete("/categories/{id}", categories.DELETECategory)
		})

		/* ----------- TRANSACTIONS ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Get("/transactions", transactions.GETTransactions)
			r.Get("/transactions/{id}", transactions.GETTransactions)
			r.Get("/transactions/by-savings-pot", transactions.GETTransactionsBySavingsPot)
			r.Get("/transactions/by-credit-pot", transactions.GETTransactionsByCreditPot)
			r.Post("/transactions", transactions.POSTTransaction)
			r.Post("/transactions/import", transactions.POSTImportTransactions)
			r.Post("/transactions/{id}/restore", transactions.POSTRestoreTransaction)
			r.Patch("/transactions/{id}", transactions.PATCHTransaction)
			r.Delete("/transactions/{id}", transactions.DELETETransaction)
		})

		/* ----------- BUDGETS ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Get("/budgets", budgets.GETBudgets)
			r.Get("/budgets/{id}", budgets.GETBudgets)
			r.Post("/budgets", budgets.POSTBudget)
			r.Patch("/budgets/{id}", budgets.PATCHBudget)
			r.Delete("/budgets/{id}", budgets.DELETEBudget)
			r.Get("/budgets/{id}/transactions", budgets.GETBudgetTransactions)
			r.Post("/budgets/{id}/trigger-recurring", recurring.POSTTriggerBudgetRecurring)
		})

		/* ----------- RECURRING TRANSACTIONS ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Get("/recurring-transactions", recurring.GETRecurringTransactions)
			r.Get("/recurring-transactions/{id}", recurring.GETRecurringTransactions)
			r.Post("/recurring-transactions", recurring.POSTRecurringTransaction)
			r.Patch("/recurring-transactions/{id}", recurring.PATCHRecurringTransaction)
			r.Delete("/recurring-transactions/{id}", recurring.DELETERecurringTransaction)
			r.Post("/recurring-transactions/{id}/trigger", recurring.POSTTriggerRecurringTransaction)
		})

		/* ----------- SAVINGS ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Get("/savings/pots", savings.GETSavingsPots)
			r.Get("/savings/pots/{id}", savings.GETSavingsPots)
			r.Post("/savings/pots", savings.POSTPot)
			r.Patch("/savings/pots/{id}", savings.PATCHPot)
			r.Delete("/savings/pots/{id}", savings.DELETEPot)
			r.Get("/savings/allocations", savings.GETSavingsAllocations)
			r.Post("/savings/allocations", savings.POSTAllocation)
			r.Delete("/savings/allocations/{id}", savings.DELETEAllocation)
			r.Get("/savings/summary", savings.GETSavingsSummary)
			r.Post("/savings/balance", savings.POSTSavingsBalance)
			r.Get("/savings/forecast", savings.GETSavingsForecast)
		})

		/* ----------- CREDITS ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Get("/credits/pots", credits.GETCreditPots)
			r.Get("/credits/pots/{id}", credits.GETCreditPots)
			r.Post("/credits/pots", credits.POSTCreditPot)
			r.Patch("/credits/pots/{id}", credits.PATCHCreditPot)
			r.Delete("/credits/pots/{id}", credits.DELETECreditPot)
			r.Get("/credits/payments", credits.GETCreditPayments)
			r.Post("/credits/payments", credits.POSTCreditPayment)
			r.Delete("/credits/payments/{id}", credits.DELETECreditPayment)
			r.Get("/credits/summary", credits.GETCreditSummary)
			r.Get("/credits/forecast", credits.GETCreditForecast)
		})

		/* ----------- DASHBOARD ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Get("/dashboard/summary", dashboard.GETSummary)
			r.Get("/dashboard/safe-to-spend", dashboard.GETSafeToSpend)
			r.Get("/dashboard/layout", dashboard.GETDashboardLayout)
			r.Post("/dashboard/layout", dashboard.POSTDashboardLayout)
			r.Get("/dashboard/widgets", dashboard.GETAvailableWidgets)
			r.Get("/dashboard/widget-data", dashboard.GETWidgetData)
			r.Post("/dashboard/init", dashboard.POSTInitializeDashboard)
		})

		/* ----------- ANALYTICS ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Get("/analytics/trends", analytics.GETAnalyticsTrends)
			r.Get("/analytics/category-breakdown", analytics.GETAnalyticsCategoryBreakdown)
			r.Get("/analytics/financial-health", analytics.GETAnalyticsFinancialHealth)
			r.Get("/analytics/history", analytics.GETAnalyticsHistory)
		})

		/* ----------- PHONE NOTIFICATIONS ----------- */
		r.Get("/push/config", push.GETPushConfig)
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Post("/push/subscription", push.POSTPushSubscription)
			r.Delete("/push/subscription", push.DELETEPushSubscription)
		})

		/* ----------- CATEGORY RULES ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Get("/category-rules", category_rules.GETCategoryRules)
			r.Post("/category-rules", category_rules.POSTCategoryRule)
			r.Post("/category-rules/apply", category_rules.POSTApplyCategoryRules)
			r.Delete("/category-rules/{id}", category_rules.DELETECategoryRule)
		})

		/* ----------- TAGS ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Get("/tags/stats", tags.GETTagStats)
			r.Get("/tags/popular", tags.GETPopularTags)
		})

		/* ----------- ALERTS ----------- */
		r.With(authHandler.AuthMiddleware).Group(func(r chi.Router) {
			r.Get("/alerts", alerts.GETAlerts)
			r.Get("/alerts/unread-count", alerts.GETUnreadAlertCount)
			r.Post("/alerts/read-all", alerts.POSTMarkAllAlertsAsRead)
			r.Post("/alerts/clear", alerts.POSTClearAlerts)
			r.Post("/alerts/{id}/read", alerts.POSTMarkAlertAsRead)
			r.Delete("/alerts/{id}", alerts.DELETEAlert)
			r.Get("/alerts/settings", alerts.GETAlertSettings)
			r.Put("/alerts/settings/{type}", alerts.PUTAlertSetting)
		})
	})
}
