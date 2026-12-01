package analytics

import (
	"net/http"
	"strconv"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
)

func GETAnalyticsTrends(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "Account not found in context")
		return
	}

	// Get months parameter (default to 6 months)
	months := 6
	if monthsStr := r.URL.Query().Get("months"); monthsStr != "" {
		if m, err := strconv.Atoi(monthsStr); err == nil && m > 0 && m <= 24 {
			months = m
		}
	}

	trends, err := db.GetSpendingTrendsByBillingCycle(accountID, months)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not get spending trends")
		return
	}

	helpers.RespondData(w, trends, len(trends))
}

func GETAnalyticsCategoryBreakdown(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "Account not found in context")
		return
	}

	// Get period (default to current billing cycle)
	period := "current_cycle"
	if p := r.URL.Query().Get("period"); p != "" {
		period = p
	}

	breakdown, err := db.GetCategoryBreakdown(accountID, period)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not get category breakdown")
		return
	}

	helpers.RespondData(w, breakdown, len(breakdown))
}

func GETAnalyticsFinancialHealth(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "Account not found in context")
		return
	}

	healthScore, err := db.CalculateFinancialHealth(accountID)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not calculate financial health")
		return
	}

	helpers.RespondData(w, healthScore, 1)
}
