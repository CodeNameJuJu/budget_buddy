package alerts

import (
	"net/http"
	"strconv"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
)

const defaultAlertLimit = 30

// GETAlerts lists the account's alerts, newest first. Any alerts that have
// become due since the hourly job last ran are raised first, so opening the
// bell is always up to date.
func GETAlerts(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	limit := defaultAlertLimit
	if limitStr := r.URL.Query().Get("limit"); limitStr != "" {
		if parsed, err := strconv.Atoi(limitStr); err == nil && parsed > 0 && parsed <= 100 {
			limit = parsed
		}
	}

	if err := db.GenerateAlerts(accountID); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not check for new alerts")
		return
	}

	alerts, err := db.GetAlerts(accountID, r.URL.Query().Get("unread_only") == "true", limit)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not load alerts")
		return
	}

	helpers.RespondData(w, alerts, len(alerts))
}

// GETUnreadAlertCount returns the number shown on the bell. It is polled, so
// it only counts and does not generate alerts.
func GETUnreadAlertCount(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	count, err := db.CountUnreadAlerts(accountID)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not count alerts")
		return
	}

	helpers.RespondData(w, map[string]int{"unread": count}, 1)
}

// GETAlertSettings returns every alert setting, with defaults for the ones
// the account has not changed
func GETAlertSettings(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	settings, err := db.GetAlertSettings(accountID)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not load alert settings")
		return
	}

	helpers.RespondData(w, settings, len(settings))
}
