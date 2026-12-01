package alerts

import (
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/CodeNameJuJu/budget_buddy/utils/types"
)

type CreateAlertPreferenceRequest struct {
	Type      string `json:"type"`
	Enabled   bool   `json:"enabled"`
	Threshold *int   `json:"threshold,omitempty"`
}

func POSTMarkAlertAsRead(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	alertIDStr := r.URL.Query().Get("alert_id")
	if alertIDStr == "" {
		helpers.RespondError(w, http.StatusBadRequest, "alert_id is required")
		return
	}

	alertID, err := strconv.ParseInt(alertIDStr, 10, 64)
	if err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid alert_id")
		return
	}

	err = db.MarkAlertAsRead(alertID, accountID)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not mark alert as read")
		return
	}

	helpers.RespondData(w, nil, 0)
}

func POSTMarkAllAlertsAsRead(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	err := db.MarkAllAlertsAsRead(accountID)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not mark all alerts as read")
		return
	}

	helpers.RespondData(w, nil, 0)
}

func POSTAlertPreference(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req CreateAlertPreferenceRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	// Validate alert type
	alertType := types.AlertType(req.Type)
	validTypes := map[types.AlertType]bool{
		types.AlertBudgetThreshold: true,
		types.AlertBudgetExceeded:  true,
		types.AlertGoalAchieved:    true,
		types.AlertGoalMilestone:   true,
		types.AlertWeeklySummary:   true,
		types.AlertMonthlySummary:  true,
	}

	if !validTypes[alertType] {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid alert type")
		return
	}

	// Validate threshold if provided
	if req.Threshold != nil && (*req.Threshold < 1 || *req.Threshold > 100) {
		helpers.RespondError(w, http.StatusBadRequest, "Threshold must be between 1 and 100")
		return
	}

	preference := &types.AlertPreference{
		AccountID: accountID,
		Type:      alertType,
		Enabled:   req.Enabled,
		Threshold: req.Threshold,
	}

	err := db.UpdateAlertPreference(preference)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not update alert preference")
		return
	}

	helpers.RespondData(w, preference, 1)
}

func POSTTriggerAlerts(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req struct {
		AlertType string `json:"alert_type,omitempty"` // "weekly", "monthly", or empty for all
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	// Generate budget threshold alerts
	if req.AlertType == "" || req.AlertType == "budget" {
		if err := db.GenerateBudgetThresholdAlerts(accountID); err != nil {
			helpers.RespondError(w, http.StatusInternalServerError, "Could not generate budget alerts")
			return
		}
	}

	// Generate goal achievement alerts
	if req.AlertType == "" || req.AlertType == "goal" {
		if err := db.GenerateGoalAchievementAlerts(accountID); err != nil {
			helpers.RespondError(w, http.StatusInternalServerError, "Could not generate goal alerts")
			return
		}

		// Generate goal milestone alerts
		if err := db.GenerateGoalMilestoneAlerts(accountID); err != nil {
			helpers.RespondError(w, http.StatusInternalServerError, "Could not generate goal milestone alerts")
			return
		}
	}

	// Generate weekly summary alerts
	if req.AlertType == "" || req.AlertType == "weekly" {
		if err := db.GenerateWeeklySummaryAlerts(accountID); err != nil {
			helpers.RespondError(w, http.StatusInternalServerError, "Could not generate weekly summary alerts")
			return
		}
	}

	// Generate monthly summary alerts
	if req.AlertType == "" || req.AlertType == "monthly" {
		if err := db.GenerateMonthlySummaryAlerts(accountID); err != nil {
			helpers.RespondError(w, http.StatusInternalServerError, "Could not generate monthly summary alerts")
			return
		}
	}

	helpers.RespondData(w, map[string]string{"message": "Alerts generated successfully"}, 1)
}
