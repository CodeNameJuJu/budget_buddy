package transactions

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

type POSTTransactionRequest struct {
	AccountID   int64   `json:"account_id"`
	CategoryID  *int64  `json:"category_id,omitempty"`
	BudgetID    *int64  `json:"budget_id,omitempty"`
	Amount      string  `json:"amount"`
	Type        string  `json:"type"`
	Description *string `json:"description,omitempty"`
	Date        string  `json:"date"`
	Notes       *string `json:"notes,omitempty"`
	Tags        *string `json:"tags,omitempty"`         // JSON array of tags
	AccountType *string `json:"account_type,omitempty"` // "checking" (default) or "savings"
}

func (p *POSTTransactionRequest) Validate() error {
	// 0 means none, as it does when editing
	if p.CategoryID != nil && *p.CategoryID == 0 {
		p.CategoryID = nil
	}
	if p.BudgetID != nil && *p.BudgetID == 0 {
		p.BudgetID = nil
	}
	if p.Amount == "" {
		return fmt.Errorf("amount is required")
	}
	if amount, err := decimal.NewFromString(p.Amount); err != nil || amount.Sign() <= 0 {
		return fmt.Errorf("amount must be a number greater than zero")
	}
	if p.Type != "income" && p.Type != "expense" {
		return fmt.Errorf("type must be 'income' or 'expense'")
	}
	if p.Date == "" {
		return fmt.Errorf("date is required")
	}
	if _, err := time.Parse("2006-01-02", p.Date); err != nil {
		return fmt.Errorf("date must be in YYYY-MM-DD format")
	}
	if p.AccountType == nil || *p.AccountType == "" {
		checking := "checking"
		p.AccountType = &checking
	}
	if *p.AccountType != "checking" && *p.AccountType != "savings" {
		return fmt.Errorf("account_type must be 'checking' or 'savings'")
	}
	return nil
}

func POSTTransaction(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req POSTTransactionRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if err := req.Validate(); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, err.Error())
		return
	}

	if req.CategoryID != nil {
		if owned, err := db.CategoryBelongsToAccount(*req.CategoryID, accountID); err != nil || !owned {
			helpers.RespondError(w, http.StatusBadRequest, "Category not found")
			return
		}
	}
	if req.BudgetID != nil {
		if owned, err := db.BudgetBelongsToAccount(*req.BudgetID, accountID); err != nil || !owned {
			helpers.RespondError(w, http.StatusBadRequest, "Budget not found")
			return
		}
	}

	amount, _ := decimal.NewFromString(req.Amount)
	date, _ := time.Parse("2006-01-02", req.Date)

	transaction := types.Transaction{
		AccountID:   accountID,
		CategoryID:  req.CategoryID,
		BudgetID:    req.BudgetID,
		Amount:      amount,
		Type:        req.Type,
		Description: req.Description,
		Date:        date,
		Notes:       req.Notes,
		Tags:        req.Tags,
		AccountType: req.AccountType,
	}
	if userID, ok := auth.GetUserIDFromContext(r); ok {
		createdBy := int64(userID)
		transaction.CreatedByUserID = &createdBy
	}
	// Category rules file a transaction that was added without a category
	if transaction.CategoryID == nil && transaction.Description != nil {
		if categoryID, err := db.CategoryForDescription(accountID, *transaction.Description, transaction.Type); err == nil {
			transaction.CategoryID = categoryID
		}
	}

	if err := db.InsertTransaction(&transaction); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not create transaction")
		return
	}

	helpers.RespondData(w, transaction, 1)
}
