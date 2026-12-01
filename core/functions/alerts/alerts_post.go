package alerts

import (
	"fmt"
	"net/http"
	"strconv"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/go-chi/chi/v5"
)

func alertIDFromPath(r *http.Request) (int64, error) {
	return strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
}

func POSTMarkAlertAsRead(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}
	alertID, err := alertIDFromPath(r)
	if err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid alert ID")
		return
	}
	if err := db.MarkAlertAsRead(alertID, accountID); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not mark the alert as read")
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
	if err := db.MarkAllAlertsAsRead(accountID); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not mark alerts as read")
		return
	}
	helpers.RespondData(w, nil, 0)
}

// POSTClearAlerts dismisses every alert, emptying the bell
func POSTClearAlerts(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}
	if err := db.ClearAlerts(accountID); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not clear your alerts")
		return
	}
	helpers.RespondData(w, nil, 0)
}

func DELETEAlert(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}
	alertID, err := alertIDFromPath(r)
	if err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid alert ID")
		return
	}
	if err := db.DismissAlert(alertID, accountID); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not dismiss the alert")
		return
	}
	helpers.RespondData(w, nil, 0)
}

type PUTAlertSettingRequest struct {
	Enabled   bool `json:"enabled"`
	Threshold *int `json:"threshold,omitempty"`
}

// validateThreshold checks a setting's threshold: a percentage for budgets,
// days ahead for bills, and none for the others
func validateThreshold(settingType types.AlertSetting, threshold *int) error {
	switch settingType {
	case types.AlertSettingBudgets:
		if threshold != nil && (*threshold < 50 || *threshold > 100) {
			return fmt.Errorf("the budget warning must be between 50%% and 100%%")
		}
	case types.AlertSettingBills:
		if threshold != nil && (*threshold < 0 || *threshold > 14) {
			return fmt.Errorf("bill reminders can be 0 to 14 days ahead")
		}
	case types.AlertSettingPayday, types.AlertSettingMonthReview:
		if threshold != nil {
			return fmt.Errorf("this alert has no threshold")
		}
	default:
		return fmt.Errorf("unknown alert setting")
	}
	return nil
}

// PUTAlertSetting saves one alert setting, such as switching bill reminders
// off or changing the budget warning percentage
func PUTAlertSetting(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	settingType := types.AlertSetting(chi.URLParam(r, "type"))
	var req PUTAlertSettingRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	if err := validateThreshold(settingType, req.Threshold); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, err.Error())
		return
	}

	setting := types.AlertPreference{Type: settingType, Enabled: req.Enabled, Threshold: req.Threshold}
	if err := db.SaveAlertSetting(accountID, setting); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not save the alert setting")
		return
	}

	helpers.RespondData(w, setting, 1)
}
