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

// maxImportRows keeps a statement import inside the request size limit
const maxImportRows = 1000

type POSTImportTransactionsRequest struct {
	Transactions []POSTTransactionRequest `json:"transactions"`
}

// POSTImportTransactions adds the rows of a bank statement in one go. Either
// every row is saved or none is, so a failed import can simply be retried.
func POSTImportTransactions(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req POSTImportTransactionsRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	if len(req.Transactions) == 0 {
		helpers.RespondError(w, http.StatusBadRequest, "No transactions to import")
		return
	}
	if len(req.Transactions) > maxImportRows {
		helpers.RespondError(w, http.StatusBadRequest, fmt.Sprintf("Import at most %d transactions at a time", maxImportRows))
		return
	}

	rules, err := db.QueryCategoryRules(accountID)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not load category rules")
		return
	}

	var createdBy *int64
	if userID, ok := auth.GetUserIDFromContext(r); ok {
		id := int64(userID)
		createdBy = &id
	}

	// Ownership is checked once per category, not once per row
	ownedCategories := map[int64]bool{}
	transactions := make([]types.Transaction, 0, len(req.Transactions))
	for i, row := range req.Transactions {
		if err := row.Validate(); err != nil {
			helpers.RespondError(w, http.StatusBadRequest, fmt.Sprintf("Row %d: %s", i+1, err.Error()))
			return
		}
		if row.CategoryID != nil && *row.CategoryID == 0 {
			row.CategoryID = nil
		}
		if row.CategoryID != nil {
			owned, checked := ownedCategories[*row.CategoryID]
			if !checked {
				owned, err = db.CategoryBelongsToAccount(*row.CategoryID, accountID)
				if err != nil {
					helpers.RespondError(w, http.StatusInternalServerError, "Could not check categories")
					return
				}
				ownedCategories[*row.CategoryID] = owned
			}
			if !owned {
				helpers.RespondError(w, http.StatusBadRequest, fmt.Sprintf("Row %d: category not found", i+1))
				return
			}
		}

		amount, _ := decimal.NewFromString(row.Amount)
		date, _ := time.Parse("2006-01-02", row.Date)
		transaction := types.Transaction{
			AccountID:       accountID,
			CategoryID:      row.CategoryID,
			Amount:          amount,
			Type:            row.Type,
			Description:     row.Description,
			Date:            date,
			Notes:           row.Notes,
			Tags:            row.Tags,
			AccountType:     row.AccountType,
			CreatedByUserID: createdBy,
		}
		if transaction.CategoryID == nil && transaction.Description != nil {
			transaction.CategoryID = db.MatchCategoryRule(rules, *transaction.Description, transaction.Type)
		}
		transactions = append(transactions, transaction)
	}

	if err := db.InsertTransactions(transactions); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not import transactions")
		return
	}

	helpers.RespondData(w, map[string]int{"imported": len(transactions)}, len(transactions))
}
