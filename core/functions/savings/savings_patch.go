package savings

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/go-chi/chi/v5"
	"github.com/shopspring/decimal"
)

// PATCHPotRequest updates only the fields that are sent. Send target,
// contribution, contribution_period or target_date as "" to clear them.
type PATCHPotRequest struct {
	Name               *string `json:"name,omitempty"`
	Icon               *string `json:"icon,omitempty"`
	Colour             *string `json:"colour,omitempty"`
	Target             *string `json:"target,omitempty"`
	Contribution       *string `json:"contribution,omitempty"`
	ContributionPeriod *string `json:"contribution_period,omitempty"`
	TargetDate         *string `json:"target_date,omitempty"` // YYYY-MM-DD
}

// optionalAmount parses an amount that may be cleared with ""
func optionalAmount(value string, field string) (*decimal.Decimal, error) {
	if strings.TrimSpace(value) == "" {
		return nil, nil
	}
	amount, err := decimal.NewFromString(strings.TrimSpace(value))
	if err != nil || amount.IsNegative() {
		return nil, fmt.Errorf("%s must be a number of zero or more", field)
	}
	return &amount, nil
}

// optionalDate parses a YYYY-MM-DD date that may be cleared with ""
func optionalDate(value string, field string) (*time.Time, error) {
	if strings.TrimSpace(value) == "" {
		return nil, nil
	}
	date, err := time.Parse("2006-01-02", strings.TrimSpace(value))
	if err != nil {
		return nil, fmt.Errorf("%s must be in YYYY-MM-DD format", field)
	}
	return &date, nil
}

func PATCHPot(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid pot ID")
		return
	}

	// Verify ownership
	existing, _, err := db.QuerySavingsPots(accountID, &id)
	if err != nil || len(existing) == 0 {
		helpers.RespondError(w, http.StatusNotFound, "Savings pot not found")
		return
	}
	pot := existing[0]

	var req PATCHPotRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if req.Name != nil {
		if strings.TrimSpace(*req.Name) == "" {
			helpers.RespondError(w, http.StatusBadRequest, "name cannot be empty")
			return
		}
		pot.Name = strings.TrimSpace(*req.Name)
	}
	if req.Icon != nil {
		pot.Icon = req.Icon
	}
	if req.Colour != nil {
		pot.Colour = req.Colour
	}
	if req.Target != nil {
		if pot.Target, err = optionalAmount(*req.Target, "target"); err != nil {
			helpers.RespondError(w, http.StatusBadRequest, err.Error())
			return
		}
	}
	if req.Contribution != nil {
		if pot.Contribution, err = optionalAmount(*req.Contribution, "contribution"); err != nil {
			helpers.RespondError(w, http.StatusBadRequest, err.Error())
			return
		}
	}
	if req.ContributionPeriod != nil {
		switch *req.ContributionPeriod {
		case "":
			pot.ContributionPeriod = nil
		case "weekly", "fortnightly", "monthly":
			pot.ContributionPeriod = req.ContributionPeriod
		default:
			helpers.RespondError(w, http.StatusBadRequest, "contribution_period must be weekly, fortnightly, or monthly")
			return
		}
	}
	if req.TargetDate != nil {
		if pot.TargetDate, err = optionalDate(*req.TargetDate, "target_date"); err != nil {
			helpers.RespondError(w, http.StatusBadRequest, err.Error())
			return
		}
	}

	if err := db.UpdateSavingsPot(&pot); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not update savings pot")
		return
	}

	helpers.RespondData(w, pot, 1)
}

type POSTSavingsBalanceRequest struct {
	// What is in the savings account; null or "" clears it
	SavingsBalance *string `json:"savings_balance"`
}

// POSTSavingsBalance records the balance of the user's real savings account,
// so the app can show how much of it is not in any pot yet
func POSTSavingsBalance(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req POSTSavingsBalanceRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	var balance *decimal.Decimal
	if req.SavingsBalance != nil {
		var err error
		if balance, err = optionalAmount(*req.SavingsBalance, "savings_balance"); err != nil {
			helpers.RespondError(w, http.StatusBadRequest, err.Error())
			return
		}
	}

	if err := db.SetSavingsBalance(accountID, balance); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not save your savings balance")
		return
	}

	helpers.RespondData(w, map[string]*decimal.Decimal{"savings_balance": balance}, 1)
}
