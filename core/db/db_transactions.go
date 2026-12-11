package db

import (
	"context"
	"database/sql"
	"errors"
	"strings"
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
	// Matches the description or notes, ignoring case
	Search *string
	Limit  int
	Offset int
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
	if filters.Search != nil {
		pattern := "%" + likeEscaper.Replace(*filters.Search) + "%"
		query = query.WhereGroup(" AND ", func(q *bun.SelectQuery) *bun.SelectQuery {
			return q.Where("t.description ILIKE ?", pattern).WhereOr("t.notes ILIKE ?", pattern)
		})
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

// likeEscaper stops % and _ typed into a search from acting as wildcards
var likeEscaper = strings.NewReplacer(`\`, `\\`, "%", `\%`, "_", `\_`)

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

// RestoreTransactionForAccount undoes SoftDeleteTransactionForAccount, bringing
// back the savings allocation or credit payment that was deleted with it
func RestoreTransactionForAccount(id int64, accountID int64) error {
	return GetDb().RunInTx(context.Background(), nil, func(ctx context.Context, tx bun.Tx) error {
		var transaction types.Transaction
		err := tx.NewSelect().
			Model(&transaction).
			Column("t.deleted_date", "t.savings_allocation_id", "t.credit_payment_id").
			Where("t.id = ?", id).
			Where("t.account_id = ?", accountID).
			Where("t.deleted_date IS NOT NULL").
			Scan(ctx)
		if errors.Is(err, sql.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}

		if _, err := tx.NewUpdate().
			Model((*types.Transaction)(nil)).
			Set("deleted_date = NULL").
			Where("id = ?", id).
			Where("account_id = ?", accountID).
			Exec(ctx); err != nil {
			return err
		}

		// Only the linked record deleted at the same moment, not one removed
		// separately from the savings or credit page
		if transaction.SavingsAllocationID != nil {
			if _, err := tx.NewUpdate().
				Model((*types.SavingsAllocation)(nil)).
				Set("deleted_date = NULL").
				Where("id = ?", *transaction.SavingsAllocationID).
				Where("account_id = ?", accountID).
				Where("deleted_date = ?", *transaction.DeletedDate).
				Exec(ctx); err != nil {
				return err
			}
		}
		if transaction.CreditPaymentID != nil {
			if _, err := tx.NewUpdate().
				Model((*types.CreditPayment)(nil)).
				Set("deleted_date = NULL").
				Where("id = ?", *transaction.CreditPaymentID).
				Where("account_id = ?", accountID).
				Where("deleted_date = ?", *transaction.DeletedDate).
				Exec(ctx); err != nil {
				return err
			}
		}
		return nil
	})
}

// ImportedSavings is a statement line recorded as money moved into or out of
// a savings pot: the allocation and the transaction that mirrors it
type ImportedSavings struct {
	Allocation  types.SavingsAllocation
	Transaction types.Transaction
}

// InsertImport saves a statement import in one go, all or none
func InsertImport(transactions []types.Transaction, savings []ImportedSavings) error {
	return GetDb().RunInTx(context.Background(), nil, func(ctx context.Context, tx bun.Tx) error {
		if len(transactions) > 0 {
			if _, err := tx.NewInsert().Model(&transactions).Exec(ctx); err != nil {
				return err
			}
		}
		for i := range savings {
			if _, err := tx.NewInsert().Model(&savings[i].Allocation).Returning("*").Exec(ctx); err != nil {
				return err
			}
			savings[i].Transaction.SavingsAllocationID = &savings[i].Allocation.ID
			if _, err := tx.NewInsert().Model(&savings[i].Transaction).Exec(ctx); err != nil {
				return err
			}
		}
		return nil
	})
}
