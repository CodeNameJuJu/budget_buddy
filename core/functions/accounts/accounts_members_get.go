package accounts

import (
	"net/http"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
)

// GETAccountMembers lists the people who share the signed-in user's account
func GETAccountMembers(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	members, err := db.QueryAccountMembers(accountID)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not load account members")
		return
	}

	helpers.RespondData(w, members, len(members))
}
