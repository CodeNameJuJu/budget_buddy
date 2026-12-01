package budgets

import (
	"fmt"
	"net/http"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/shopspring/decimal"
)

type POSTBudgetRequest struct {
	CategoryID int64  `json:"category_id"`
	Name       string `json:"name"`
	Amount     string `json:"amount"`
	Period     string `json:"period"`
	StartDate  string `json:"start_date"`
	EndDate    string `json:"end_date,omitempty"`
}

func (p *POSTBudgetRequest) Validate() error {
	if p.CategoryID == 0 {
		return fmt.Errorf("category_id is required")
	}
	if p.Name == "" {
		return fmt.Errorf("name is required")
	}
	if p.Amount == "" {
		return fmt.Errorf("amount is required")
	}
	if amount, err := decimal.NewFromString(p.Amount); err != nil || amount.IsNegative() {
		return fmt.Errorf("amount must be a number of zero or more")
	}
	if p.Period != "monthly" && p.Period != "weekly" && p.Period != "yearly" {
		return fmt.Errorf("period must be 'monthly', 'weekly', or 'yearly'")
	}
	if p.StartDate == "" {
		return fmt.Errorf("start_date is required")
	}
	startDate, err := time.Parse("2006-01-02", p.StartDate)
	if err != nil {
		return fmt.Errorf("start_date must be in YYYY-MM-DD format")
	}
	if p.EndDate != "" {
		endDate, err := time.Parse("2006-01-02", p.EndDate)
		if err != nil {
			return fmt.Errorf("end_date must be in YYYY-MM-DD format")
		}
		if !endDate.After(startDate) {
			return fmt.Errorf("end_date must be after start_date")
		}
	}
	return nil
}

func POSTBudget(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req POSTBudgetRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if err := req.Validate(); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, err.Error())
		return
	}

	if owned, err := db.CategoryBelongsToAccount(req.CategoryID, accountID); err != nil || !owned {
		helpers.RespondError(w, http.StatusBadRequest, "Category not found")
		return
	}

	amount, _ := decimal.NewFromString(req.Amount)
	startDate, _ := time.Parse("2006-01-02", req.StartDate)

	budget := types.Budget{
		AccountID:  accountID,
		CategoryID: req.CategoryID,
		Name:       req.Name,
		Amount:     amount,
		Period:     req.Period,
		StartDate:  startDate,
	}

	if req.EndDate != "" {
		endDate, err := time.Parse("2006-01-02", req.EndDate)
		if err != nil {
			helpers.RespondError(w, http.StatusBadRequest, "end_date must be in YYYY-MM-DD format")
			return
		}
		budget.EndDate = &endDate
	}

	if err := db.InsertBudget(&budget); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not create budget")
		return
	}

	helpers.RespondData(w, budget, 1)
}
