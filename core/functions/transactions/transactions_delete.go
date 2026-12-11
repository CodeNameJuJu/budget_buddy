package transactions

import (
	"net/http"
	"strconv"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/go-chi/chi/v5"
)

func DELETETransaction(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid transaction ID")
		return
	}

	if err := db.SoftDeleteTransactionForAccount(id, accountID); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not delete transaction")
		return
	}

	helpers.RespondData(w, nil, 0)
}

// POSTRestoreTransaction undoes a delete, for the Undo button shown after it
func POSTRestoreTransaction(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid transaction ID")
		return
	}

	if err := db.RestoreTransactionForAccount(id, accountID); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not restore transaction")
		return
	}

	helpers.RespondData(w, nil, 0)
}
