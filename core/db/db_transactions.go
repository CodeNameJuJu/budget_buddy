package db

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/uptrace/bun"
)

type TransactionFilters struct {
	AccountID     int64
	TransactionID *int64
	CategoryID    *int64
	BudgetID      *int64
	Type          *string
	DateFrom      *time.Time
	DateTo        *time.Time
	Limit         int
	Offset        int
}

func QueryTransactions(filters TransactionFilters) ([]types.Transaction, int, error) {
	db := GetDb()
	var transactions []types.Transaction

	query := db.NewSelect().Model(&transactions).
		Relation("Category").
		Relation("Budget").
		Where("t.account_id = ?", filters.AccountID).
		Where("t.deleted_date IS NULL").
		Order("t.date DESC")

	if filters.TransactionID != nil {
		query = query.Where("t.id = ?", *filters.TransactionID)
	}
	if filters.CategoryID != nil {
		query = query.Where("t.category_id = ?", *filters.CategoryID)
	}
	if filters.BudgetID != nil {
		query = query.Where("t.budget_id = ?", *filters.BudgetID)
	}
	if filters.Type != nil {
		query = query.Where("t.type = ?", *filters.Type)
	}
	if filters.DateFrom != nil {
		query = query.Where("t.date >= ?", *filters.DateFrom)
	}
	if filters.DateTo != nil {
		query = query.Where("t.date <= ?", *filters.DateTo)
	}

	if filters.Limit > 0 {
		query = query.Limit(filters.Limit)
	} else {
		query = query.Limit(50)
	}

	if filters.Offset > 0 {
		query = query.Offset(filters.Offset)
	}

	count, err := query.ScanAndCount(context.Background())
	return transactions, count, err
}

func InsertTransaction(transaction *types.Transaction) error {
	db := GetDb()
	_, err := db.NewInsert().Model(transaction).
		Returning("*").
		Exec(context.Background())
	return err
}

func UpdateTransaction(transaction *types.Transaction) error {
	db := GetDb()
	now := time.Now()
	transaction.ModifiedDate = &now

	_, err := db.NewUpdate().Model(transaction).
		WherePK().
		OmitZero().
		Returning("*").
		Exec(context.Background())
	return err
}

func UpdateTransactionForAccount(transaction *types.Transaction, accountID int64) error {
	db := GetDb()
	now := time.Now()
	transaction.ModifiedDate = &now

	_, err := db.NewUpdate().
		Model(transaction).
		Column("category_id", "budget_id", "amount", "type", "description", "date", "notes", "tags", "account_type", "modified_date").
		Where("id = ?", transaction.ID).
		Where("account_id = ?", accountID).
		Where("deleted_date IS NULL").
		Returning("*").
		Exec(context.Background())
	return err
}

// SoftDeleteTransactionForAccount deletes a transaction. A transaction that
// records a savings allocation or credit payment takes that record with it,
// so pot balances never disagree with the transaction list.
func SoftDeleteTransactionForAccount(id int64, accountID int64) error {
	now := time.Now()
	return GetDb().RunInTx(context.Background(), nil, func(ctx context.Context, tx bun.Tx) error {
		var transaction types.Transaction
		err := tx.NewUpdate().
			Model(&transaction).
			Set("deleted_date = ?", now).
			Where("id = ?", id).
			Where("account_id = ?", accountID).
			Where("deleted_date IS NULL").
			Returning("savings_allocation_id, credit_payment_id").
			Scan(ctx)
		if errors.Is(err, sql.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}

		if transaction.SavingsAllocationID != nil {
			if _, err := tx.NewUpdate().
				Model((*types.SavingsAllocation)(nil)).
				Set("deleted_date = ?", now).
				Where("id = ?", *transaction.SavingsAllocationID).
				Where("account_id = ?", accountID).
				Where("deleted_date IS NULL").
				Exec(ctx); err != nil {
				return err
			}
		}
		if transaction.CreditPaymentID != nil {
			if _, err := tx.NewUpdate().
				Model((*types.CreditPayment)(nil)).
				Set("deleted_date = ?", now).
				Where("id = ?", *transaction.CreditPaymentID).
				Where("account_id = ?", accountID).
				Where("deleted_date IS NULL").
				Exec(ctx); err != nil {
				return err
			}
		}
		return nil
	})
}

func QueryTransactionsBySavingsPot(accountID int64, savingsPotID int64) ([]types.Transaction, int, error) {
	db := GetDb()
	var transactions []types.Transaction

	query := db.NewSelect().Model(&transactions).
		Relation("Category").
		Relation("Budget").
		Relation("SavingsAllocation").
		Relation("SavingsAllocation.SavingsPot").
		Where("t.account_id = ?", accountID).
		Where("t.deleted_date IS NULL").
		Where("savings_allocation.savings_pot_id = ?", savingsPotID).
		Order("t.date DESC")

	count, err := query.ScanAndCount(context.Background())
	return transactions, count, err
}

func QueryTransactionsByCreditPot(accountID int64, creditPotID int64) ([]types.Transaction, int, error) {
	db := GetDb()
	var transactions []types.Transaction

	query := db.NewSelect().Model(&transactions).
		Relation("Category").
		Relation("Budget").
		Relation("CreditPayment").
		Relation("CreditPayment.CreditPot").
		Where("t.account_id = ?", accountID).
		Where("t.deleted_date IS NULL").
		Where("credit_payment.credit_pot_id = ?", creditPotID).
		Order("t.date DESC")

	count, err := query.ScanAndCount(context.Background())
	return transactions, count, err
}
