package budgets

import (
	"net/http"
	"strconv"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/go-chi/chi/v5"
	"github.com/shopspring/decimal"
)

// PATCHBudgetRequest updates only the fields that are sent. Send end_date as
// "" to remove it.
type PATCHBudgetRequest struct {
	CategoryID *int64  `json:"category_id,omitempty"`
	Name       *string `json:"name,omitempty"`
	Amount     *string `json:"amount,omitempty"`
	Period     *string `json:"period,omitempty"`
	StartDate  *string `json:"start_date,omitempty"`
	EndDate    *string `json:"end_date,omitempty"`
}

func PATCHBudget(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid budget ID")
		return
	}

	// Verify ownership
	existing, _, err := db.QueryBudgets(accountID, &id)
	if err != nil || len(existing) == 0 {
		helpers.RespondError(w, http.StatusNotFound, "Budget not found")
		return
	}
	budget := &existing[0]

	var req PATCHBudgetRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if req.CategoryID != nil {
		if owned, err := db.CategoryBelongsToAccount(*req.CategoryID, accountID); err != nil || !owned {
			helpers.RespondError(w, http.StatusBadRequest, "Category not found")
			return
		}
		budget.CategoryID = *req.CategoryID
		budget.Category = nil
	}
	if req.Name != nil {
		if *req.Name == "" {
			helpers.RespondError(w, http.StatusBadRequest, "name cannot be empty")
			return
		}
		budget.Name = *req.Name
	}
	// A budget with recurring expenses is calculated from them, so a manual
	// amount is ignored
	if req.Amount != nil && !budget.AmountFromRecurring {
		amount, parseErr := decimal.NewFromString(*req.Amount)
		if parseErr != nil || amount.IsNegative() {
			helpers.RespondError(w, http.StatusBadRequest, "amount must be a number of zero or more")
			return
		}
		budget.Amount = amount
	}
	if req.Period != nil {
		switch *req.Period {
		case "weekly", "monthly", "yearly":
			budget.Period = *req.Period
		default:
			helpers.RespondError(w, http.StatusBadRequest, "period must be weekly, monthly, or yearly")
			return
		}
	}
	if req.StartDate != nil {
		startDate, parseErr := time.Parse("2006-01-02", *req.StartDate)
		if parseErr != nil {
			helpers.RespondError(w, http.StatusBadRequest, "Invalid start_date format")
			return
		}
		budget.StartDate = startDate
	}
	if req.EndDate != nil {
		budget.EndDate = nil
		if *req.EndDate != "" {
			endDate, parseErr := time.Parse("2006-01-02", *req.EndDate)
			if parseErr != nil {
				helpers.RespondError(w, http.StatusBadRequest, "Invalid end_date format")
				return
			}
			budget.EndDate = &endDate
		}
	}
	if budget.EndDate != nil && !budget.EndDate.After(budget.StartDate) {
		helpers.RespondError(w, http.StatusBadRequest, "end_date must be after start_date")
		return
	}

	if err := db.UpdateBudget(budget); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not update budget")
		return
	}

	helpers.RespondData(w, budget, 1)
}
