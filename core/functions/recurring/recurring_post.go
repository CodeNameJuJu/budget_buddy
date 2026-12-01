package recurring

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/shopspring/decimal"
	"github.com/uptrace/bun"
)

// POSTRecurringTransactionRequest creates a bill (an expense on a budget) or a
// recurring income. Income has no budget; it needs an income category and a
// pay day, and is recorded automatically on that day every month.
type POSTRecurringTransactionRequest struct {
	BudgetID     *int64  `json:"budget_id,omitempty"`
	CategoryID   *int64  `json:"category_id,omitempty"`
	Amount       string  `json:"amount"`
	Type         string  `json:"type"`
	Description  string  `json:"description"`
	Notes        *string `json:"notes,omitempty"`
	DueDay       *int    `json:"due_day,omitempty"`
	EarnerUserID *int64  `json:"earner_user_id,omitempty"`
	// Income only: record this month's payment now because it has already
	// been paid
	RecordThisMonth bool `json:"record_this_month,omitempty"`
}

func (p *POSTRecurringTransactionRequest) Validate() error {
	if p.Type == "" {
		p.Type = "expense"
	}
	if p.Type != "income" && p.Type != "expense" {
		return fmt.Errorf("type must be 'income' or 'expense'")
	}
	if p.Description == "" {
		return fmt.Errorf("description is required")
	}
	if p.Amount == "" {
		return fmt.Errorf("amount is required")
	}
	amount, err := decimal.NewFromString(p.Amount)
	if err != nil {
		return fmt.Errorf("amount must be a valid number")
	}
	if amount.Sign() <= 0 {
		return fmt.Errorf("amount must be greater than zero")
	}
	if p.DueDay != nil && (*p.DueDay < 1 || *p.DueDay > 31) {
		return fmt.Errorf("due_day must be between 1 and 31")
	}
	if p.Type == "expense" {
		if p.BudgetID == nil || *p.BudgetID == 0 {
			return fmt.Errorf("budget_id is required")
		}
		if p.EarnerUserID != nil || p.RecordThisMonth {
			return fmt.Errorf("earner_user_id and record_this_month only apply to income")
		}
		return nil
	}
	if p.BudgetID != nil {
		return fmt.Errorf("income does not belong to a budget")
	}
	if p.CategoryID == nil {
		return fmt.Errorf("category_id is required for income")
	}
	if p.DueDay == nil {
		return fmt.Errorf("due_day (the pay day) is required for income")
	}
	return nil
}

func POSTRecurringTransaction(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req POSTRecurringTransactionRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if err := req.Validate(); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, err.Error())
		return
	}

	amount, _ := decimal.NewFromString(req.Amount)
	item := types.RecurringTransaction{
		AccountID:   accountID,
		BudgetID:    req.BudgetID,
		CategoryID:  req.CategoryID,
		Amount:      amount,
		Type:        req.Type,
		Description: req.Description,
		Notes:       req.Notes,
		DueDay:      req.DueDay,
		IsActive:    true,
	}

	if req.Type == "expense" {
		// The budget must belong to the caller's account
		budgets, _, err := db.QueryBudgets(accountID, req.BudgetID)
		if err != nil || len(budgets) == 0 {
			helpers.RespondError(w, http.StatusNotFound, "Budget not found")
			return
		}
		// Default the category to the budget's category so the transaction still
		// counts towards the budget if the link is ever removed
		if item.CategoryID == nil {
			item.CategoryID = &budgets[0].CategoryID
		} else if owned, err := db.CategoryBelongsToAccount(*item.CategoryID, accountID); err != nil || !owned {
			helpers.RespondError(w, http.StatusBadRequest, "Category not found")
			return
		}
	} else {
		if message := validateIncomeLinks(accountID, req.CategoryID, req.EarnerUserID); message != "" {
			helpers.RespondError(w, http.StatusBadRequest, message)
			return
		}
		item.EarnerUserID = req.EarnerUserID
		if item.EarnerUserID == nil {
			if userID, ok := auth.GetUserIDFromContext(r); ok {
				earner := int64(userID)
				item.EarnerUserID = &earner
			}
		}
	}

	err := db.GetDb().RunInTx(context.Background(), nil, func(ctx context.Context, tx bun.Tx) error {
		if _, err := tx.NewInsert().Model(&item).Returning("*").Exec(ctx); err != nil {
			return err
		}
		if !req.RecordThisMonth {
			return nil
		}
		billingCycleDay, loc := db.GetAccountBillingSettings(accountID)
		cycleStart, _ := db.CycleBounds(billingCycleDay, time.Now().In(loc))
		payDate := db.IncomePayDate(cycleStart, billingCycleDay, *item.DueDay)
		// Not paid yet this month: the hourly job records it on the day
		if payDate.After(time.Now().In(loc)) {
			return nil
		}
		_, err := db.RecordIncomeForCycle(ctx, tx, item, payDate, cycleStart, db.ShiftCycle(cycleStart, billingCycleDay, 1))
		return err
	})
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not create recurring transaction")
		return
	}

	if err := db.RecalculateBudgetAmount(item.BudgetID); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not recalculate budget amount")
		return
	}

	helpers.RespondData(w, item, 1)
}

// validateIncomeLinks checks that an income's category is one of the account's
// income categories and that the earner shares the account. It returns an
// error message, or "" when both are fine.
func validateIncomeLinks(accountID int64, categoryID *int64, earnerUserID *int64) string {
	if categoryID != nil {
		categoryType, err := db.CategoryTypeForAccount(*categoryID, accountID)
		if err != nil {
			return "Category not found"
		}
		if categoryType != "income" {
			return "Recurring income needs an income category"
		}
	}
	if earnerUserID != nil {
		if member, err := db.UserBelongsToAccount(*earnerUserID, accountID); err != nil || !member {
			return "The earner must be someone who shares this account"
		}
	}
	return ""
}
