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

type ImportTransactionRow struct {
	POSTTransactionRequest
	// Records the line as this bill's capture for its period
	RecurringTransactionID *int64 `json:"recurring_transaction_id,omitempty"`
	// Records the line as money moved into (expense) or out of (income) this
	// savings pot, which is not counted as spending or income
	SavingsPotID *int64 `json:"savings_pot_id,omitempty"`
}

type POSTImportTransactionsRequest struct {
	Transactions []ImportTransactionRow `json:"transactions"`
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
	bills, _, err := db.QueryRecurringTransactions(db.RecurringTransactionFilters{AccountID: accountID})
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not load bills")
		return
	}
	billsByID := make(map[int64]types.RecurringTransaction, len(bills))
	for _, bill := range bills {
		billsByID[bill.ID] = bill
	}

	var createdBy *int64
	if userID, ok := auth.GetUserIDFromContext(r); ok {
		id := int64(userID)
		createdBy = &id
	}

	// Ownership is checked once per category and pot, not once per row
	ownedCategories := map[int64]bool{}
	ownedPots := map[int64]bool{}
	transactions := make([]types.Transaction, 0, len(req.Transactions))
	var savings []db.ImportedSavings
	for i, row := range req.Transactions {
		fail := func(status int, message string) {
			helpers.RespondError(w, status, fmt.Sprintf("Row %d: %s", i+1, message))
		}
		if err := row.Validate(); err != nil {
			fail(http.StatusBadRequest, err.Error())
			return
		}
		amount, _ := decimal.NewFromString(row.Amount)
		date, _ := time.Parse("2006-01-02", row.Date)

		if row.SavingsPotID != nil {
			owned, checked := ownedPots[*row.SavingsPotID]
			if !checked {
				owned, err = db.SavingsPotBelongsToAccount(*row.SavingsPotID, accountID)
				if err != nil {
					helpers.RespondError(w, http.StatusInternalServerError, "Could not check savings pots")
					return
				}
				ownedPots[*row.SavingsPotID] = owned
			}
			if !owned {
				fail(http.StatusBadRequest, "savings pot not found")
				return
			}
			savings = append(savings, savingsImport(accountID, *row.SavingsPotID, amount, row, date, createdBy))
			continue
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
				fail(http.StatusBadRequest, "category not found")
				return
			}
		}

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
		if row.RecurringTransactionID != nil {
			bill, ok := billsByID[*row.RecurringTransactionID]
			if !ok || bill.Type != row.Type {
				fail(http.StatusBadRequest, "bill not found")
				return
			}
			// Captured the way the Bills page captures it, with the bank's
			// wording kept in the notes
			description := bill.Description
			transaction.RecurringTransactionID = &bill.ID
			transaction.BudgetID = bill.BudgetID
			transaction.CategoryID = bill.CategoryID
			transaction.Notes = row.Description
			transaction.Description = &description
		}
		if transaction.CategoryID == nil && transaction.Description != nil {
			transaction.CategoryID = db.MatchCategoryRule(rules, *transaction.Description, transaction.Type)
		}
		transactions = append(transactions, transaction)
	}

	if err := db.InsertImport(transactions, savings); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not import transactions")
		return
	}

	imported := len(transactions) + len(savings)
	helpers.RespondData(w, map[string]int{"imported": imported}, imported)
}

// savingsImport records money paid into a pot (an expense on the bank
// statement) or taken out of it (income), as the Savings page does
func savingsImport(accountID int64, potID int64, amount decimal.Decimal, row ImportTransactionRow, date time.Time, createdBy *int64) db.ImportedSavings {
	accountType := "savings"
	description := "Savings deposit"
	transactionType := "income"
	allocationAmount := amount
	if row.Type == "income" {
		description = "Savings withdrawal"
		transactionType = "expense"
		allocationAmount = amount.Neg()
	}
	return db.ImportedSavings{
		Allocation: types.SavingsAllocation{
			AccountID:    accountID,
			SavingsPotID: potID,
			Amount:       allocationAmount,
			Notes:        row.Description,
		},
		Transaction: types.Transaction{
			AccountID:       accountID,
			Amount:          amount,
			Type:            transactionType,
			Description:     &description,
			Date:            date,
			Notes:           row.Description,
			AccountType:     &accountType,
			CreatedByUserID: createdBy,
		},
	}
}
