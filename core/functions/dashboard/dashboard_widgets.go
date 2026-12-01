package dashboard

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/shopspring/decimal"
)

func GETDashboardLayout(w http.ResponseWriter, r *http.Request) {
	userIDInt, ok := auth.GetUserIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}
	userID := int64(userIDInt)

	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	layout, err := db.GetDashboardLayout(userID)
	if err != nil {
		// If no layout exists, create default one
		defaultLayout := &types.DashboardLayout{
			UserID:    userID,
			AccountID: accountID,
			Name:      "Main Dashboard",
			IsActive:  true,
			Layout:    db.GetDefaultDashboardLayout(),
		}

		err = db.CreateOrUpdateDashboardLayout(defaultLayout)
		if err != nil {
			helpers.RespondError(w, http.StatusInternalServerError, "Could not create default layout: "+err.Error())
			return
		}
		layout = defaultLayout
	}

	helpers.RespondData(w, layout, 1)
}

func POSTDashboardLayout(w http.ResponseWriter, r *http.Request) {
	userIDInt, ok := auth.GetUserIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}
	userID := int64(userIDInt)

	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req struct {
		Name   string `json:"name"`
		Layout string `json:"layout"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if req.Layout == "" {
		helpers.RespondError(w, http.StatusBadRequest, "layout is required")
		return
	}

	name := req.Name
	if name == "" {
		name = "Main Dashboard"
	}

	layout := &types.DashboardLayout{
		UserID:    userID,
		AccountID: accountID,
		Name:      name,
		Layout:    req.Layout,
		IsActive:  true,
	}

	err := db.CreateOrUpdateDashboardLayout(layout)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not save layout: "+err.Error())
		return
	}

	helpers.RespondData(w, layout, 1)
}

func GETAvailableWidgets(w http.ResponseWriter, r *http.Request) {
	widgets := db.GetAvailableWidgets()
	helpers.RespondData(w, widgets, len(widgets))
}

func GETWidgetData(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	widgetType := r.URL.Query().Get("widget_type")

	if widgetType == "" {
		helpers.RespondError(w, http.StatusBadRequest, "widget_type is required")
		return
	}

	// Get widget data based on type
	data, err := getWidgetDataByType(accountID, types.WidgetType(widgetType))
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not get widget data")
		return
	}

	helpers.RespondData(w, data, 1)
}

func getWidgetDataByType(accountID int64, widgetType types.WidgetType) (interface{}, error) {
	switch widgetType {
	case types.WidgetBalance:
		return getBalanceWidgetData(accountID)
	case types.WidgetRecentTransactions:
		return getRecentTransactionsWidgetData(accountID)
	case types.WidgetBudgetProgress:
		return getBudgetProgressWidgetData(accountID)
	case types.WidgetGoalsOverview:
		return getGoalsOverviewWidgetData(accountID)
	case types.WidgetSpendingTrends:
		return getSpendingTrendsWidgetData(accountID)
	case types.WidgetCategoryBreakdown:
		return getCategoryBreakdownWidgetData(accountID)
	case types.WidgetFinancialHealth:
		return getFinancialHealthWidgetData(accountID)
	case types.WidgetAlerts:
		return getAlertsWidgetData(accountID)
	case types.WidgetSavingsSummary:
		return getSavingsSummaryWidgetData(accountID)
	default:
		return nil, nil
	}
}

// getBillingCycleDateRange returns the account's current billing cycle in
// its timezone
func getBillingCycleDateRange(accountID int64) (time.Time, time.Time) {
	return db.CurrentBillingCycle(accountID)
}

func getBalanceWidgetData(accountID int64) (interface{}, error) {
	from, to := getBillingCycleDateRange(accountID)

	summary, err := db.GetDashboardSummary(accountID, from, to)
	if err != nil {
		return map[string]interface{}{
			"balance":  "0",
			"income":   "0",
			"expenses": "0",
			"period":   from.Format("Jan 2") + " - " + to.Format("Jan 2"),
		}, nil
	}

	return map[string]interface{}{
		"balance":  summary.Balance.String(),
		"income":   summary.TotalIncome.String(),
		"expenses": summary.TotalExpenses.String(),
		"period":   from.Format("Jan 2") + " - " + to.Format("Jan 2"),
	}, nil
}

func getRecentTransactionsWidgetData(accountID int64) (interface{}, error) {
	from, to := getBillingCycleDateRange(accountID)

	summary, err := db.GetDashboardSummary(accountID, from, to)
	if err != nil {
		return map[string]interface{}{
			"transactions": []interface{}{},
			"count":        0,
		}, nil
	}

	return map[string]interface{}{
		"transactions": summary.RecentTrans,
		"count":        len(summary.RecentTrans),
		"period":       from.Format("Jan 2") + " - " + to.Format("Jan 2"),
	}, nil
}

func getBudgetProgressWidgetData(accountID int64) (interface{}, error) {
	budgets, _, err := db.QueryBudgets(accountID, nil)
	if err != nil {
		// Return empty data instead of error
		return map[string]interface{}{
			"budgets": []interface{}{},
			"count":   0,
		}, nil
	}

	_, loc := db.GetAccountBillingSettings(accountID)
	now := time.Now().In(loc)

	// Filter active budgets and calculate progress
	activeBudgets := []map[string]interface{}{}
	for _, budget := range budgets {
		if budget.StartDate.After(now) {
			continue
		}

		progress := 0.0
		spentStr := "0"
		if budget.Spent != nil {
			if budget.Amount.IsPositive() {
				progress = budget.Spent.Div(budget.Amount).Mul(decimal.NewFromFloat(100)).InexactFloat64()
			}
			spentStr = budget.Spent.String()
		}

		activeBudgets = append(activeBudgets, map[string]interface{}{
			"id":          budget.ID,
			"name":        budget.Name,
			"spent":       spentStr,
			"amount":      budget.Amount.String(),
			"progress":    progress,
			"category":    budget.Category.Name,
			"category_id": budget.CategoryID,
			"start_date":  budget.StartDate,
			"period":      budget.Period,
		})
	}

	return map[string]interface{}{
		"budgets": activeBudgets,
		"count":   len(activeBudgets),
	}, nil
}

func getGoalsOverviewWidgetData(accountID int64) (interface{}, error) {
	goals, _, err := db.QuerySavingsGoals(accountID, nil)
	if err != nil {
		// Return empty data instead of error
		return map[string]interface{}{
			"goals": []interface{}{},
			"count": 0,
		}, nil
	}

	var activeGoals []map[string]interface{}
	for _, goal := range goals {
		if !goal.IsActive {
			continue
		}

		activeGoals = append(activeGoals, map[string]interface{}{
			"id":                   goal.ID,
			"name":                 goal.Name,
			"current_amount":       goal.CurrentAmount.String(),
			"target_amount":        goal.TargetAmount.String(),
			"progress":             goal.ProgressPercentage.InexactFloat64(),
			"monthly_contribution": goal.MonthlyRequired.String(),
		})
	}

	return map[string]interface{}{
		"goals": activeGoals,
		"count": len(activeGoals),
	}, nil
}

func getSpendingTrendsWidgetData(accountID int64) (interface{}, error) {
	trends, err := db.GetSpendingTrendsByBillingCycle(accountID, 6)
	if err != nil {
		return map[string]interface{}{
			"trends": []interface{}{},
			"period": "6 billing cycles",
		}, nil
	}

	return map[string]interface{}{
		"trends": trends,
		"period": "6 billing cycles",
	}, nil
}

func getCategoryBreakdownWidgetData(accountID int64) (interface{}, error) {
	from, to := getBillingCycleDateRange(accountID)

	breakdown, err := db.GetCategoryBreakdownByDateRange(accountID, from, to)
	if err != nil {
		return map[string]interface{}{
			"breakdown": []interface{}{},
			"period":    from.Format("Jan 2") + " - " + to.Format("Jan 2"),
		}, nil
	}

	return map[string]interface{}{
		"breakdown": breakdown,
		"period":    from.Format("Jan 2") + " - " + to.Format("Jan 2"),
	}, nil
}

func getFinancialHealthWidgetData(accountID int64) (interface{}, error) {
	from, to := getBillingCycleDateRange(accountID)

	health, err := db.CalculateFinancialHealth(accountID)
	if err != nil {
		return map[string]interface{}{
			"score":            0,
			"savings_rate":     "0",
			"budget_adherence": "0",
			"income_stability": "0",
			"recommendations":  []string{},
			"period":           from.Format("Jan 2") + " - " + to.Format("Jan 2"),
		}, nil
	}

	grade := "F"
	switch {
	case health.Score >= 90:
		grade = "A"
	case health.Score >= 80:
		grade = "B"
	case health.Score >= 70:
		grade = "C"
	case health.Score >= 60:
		grade = "D"
	}

	return map[string]interface{}{
		"score":            health.Score,
		"grade":            grade,
		"savings_rate":     health.SavingsRate.String(),
		"budget_adherence": health.BudgetAdherence.String(),
		"income_stability": health.IncomeStability.String(),
		"recommendations":  health.Recommendations,
		"period":           from.Format("Jan 2") + " - " + to.Format("Jan 2"),
	}, nil
}

func getAlertsWidgetData(accountID int64) (interface{}, error) {
	alerts, _, err := db.GetAlerts(accountID, false, 5) // Get 5 most recent alerts
	if err != nil {
		return nil, err
	}

	// Get actual unread count
	_, unreadCount, err := db.GetAlerts(accountID, true, 0)
	if err != nil {
		unreadCount = 0
	}

	return map[string]interface{}{
		"alerts": alerts,
		"count":  len(alerts),
		"unread": unreadCount,
	}, nil
}

func getSavingsSummaryWidgetData(accountID int64) (interface{}, error) {
	summary, err := db.GetSavingsSummary(accountID)
	if err != nil {
		// Return empty data instead of error
		return map[string]interface{}{
			"total_balance": "0",
			"total_pots":    0,
			"pots":          []interface{}{},
		}, nil
	}

	return summary, nil
}
