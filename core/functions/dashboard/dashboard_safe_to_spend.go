package dashboard

import (
	"net/http"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
)

// GETSafeToSpend returns how much can still be spent before the next payday
// once the money left in budgets (including bills still due) is set aside
func GETSafeToSpend(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	// Record any salary that was paid since the hourly job last ran, so the
	// number is right first thing on payday
	if _, err := db.RecordDueIncome(accountID); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not record recurring income")
		return
	}

	result, err := db.GetSafeToSpend(accountID)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not work out safe to spend")
		return
	}

	helpers.RespondData(w, result, 1)
}
