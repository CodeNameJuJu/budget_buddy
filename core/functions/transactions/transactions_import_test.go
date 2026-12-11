package transactions

import (
	"testing"
	"time"

	"github.com/shopspring/decimal"
)

func TestSavingsImport(t *testing.T) {
	date := time.Date(2026, 12, 26, 0, 0, 0, 0, time.UTC)
	description := "TRANSFER TO SAVINGS"
	userID := int64(4)

	tests := []struct {
		name            string
		rowType         string
		wantAllocation  string
		wantType        string
		wantDescription string
	}{
		{name: "money out of the bank account is a deposit", rowType: "expense", wantAllocation: "250", wantType: "income", wantDescription: "Savings deposit"},
		{name: "money into the bank account is a withdrawal", rowType: "income", wantAllocation: "-250", wantType: "expense", wantDescription: "Savings withdrawal"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			row := ImportTransactionRow{POSTTransactionRequest: POSTTransactionRequest{Type: tt.rowType, Description: &description}}
			got := savingsImport(2, 7, decimal.RequireFromString("250"), row, date, &userID)

			if got.Allocation.SavingsPotID != 7 || got.Allocation.AccountID != 2 {
				t.Errorf("allocation pot/account = %d/%d, want 7/2", got.Allocation.SavingsPotID, got.Allocation.AccountID)
			}
			if !got.Allocation.Amount.Equal(decimal.RequireFromString(tt.wantAllocation)) {
				t.Errorf("allocation amount = %s, want %s", got.Allocation.Amount, tt.wantAllocation)
			}
			if got.Transaction.Type != tt.wantType || *got.Transaction.Description != tt.wantDescription {
				t.Errorf("transaction = %s %q, want %s %q", got.Transaction.Type, *got.Transaction.Description, tt.wantType, tt.wantDescription)
			}
			if !got.Transaction.Amount.Equal(decimal.RequireFromString("250")) || *got.Transaction.AccountType != "savings" {
				t.Errorf("transaction amount/account = %s/%s, want 250/savings", got.Transaction.Amount, *got.Transaction.AccountType)
			}
			if !got.Transaction.Date.Equal(date) || *got.Transaction.Notes != description || *got.Transaction.CreatedByUserID != userID {
				t.Errorf("transaction keeps the statement's date, wording and who imported it")
			}
		})
	}
}

func TestValidateTreatsZeroIDsAsNone(t *testing.T) {
	zero := int64(0)
	req := POSTTransactionRequest{Amount: "10", Type: "expense", Date: "2026-12-11", CategoryID: &zero, BudgetID: &zero}
	if err := req.Validate(); err != nil {
		t.Fatalf("Validate() error = %v", err)
	}
	if req.CategoryID != nil || req.BudgetID != nil {
		t.Errorf("category/budget = %v/%v, want nil/nil", req.CategoryID, req.BudgetID)
	}
}
