package db

import (
	"context"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/shopspring/decimal"
	"github.com/uptrace/bun"
)

// ====================================================================================================
// region Savings pots
// ====================================================================================================

func QuerySavingsPots(accountID int64, potID *int64) ([]types.SavingsPot, int, error) {
	db := GetDb()
	var pots []types.SavingsPot

	query := db.NewSelect().Model(&pots).
		Where("sp.account_id = ?", accountID).
		Where("sp.deleted_date IS NULL").
		Order("sp.name ASC")

	if potID != nil {
		query = query.Where("sp.id = ?", *potID)
	}

	count, err := query.ScanAndCount(context.Background())
	if err != nil {
		return nil, 0, err
	}

	// Calculate allocated total for each pot
	for i := range pots {
		allocated, calcErr := calculatePotAllocated(pots[i].ID, pots[i].AccountID)
		if calcErr != nil {
			continue
		}
		pots[i].Allocated = &allocated
	}

	return pots, count, nil
}

func calculatePotAllocated(potID int64, accountID int64) (decimal.Decimal, error) {
	db := GetDb()
	var allocated decimal.Decimal

	err := db.NewSelect().
		Model((*types.SavingsAllocation)(nil)).
		ColumnExpr("COALESCE(SUM(amount), 0)").
		Where("savings_pot_id = ?", potID).
		Where("account_id = ?", accountID).
		Where("deleted_date IS NULL").
		Scan(context.Background(), &allocated)

	return allocated, err
}

func InsertSavingsPot(pot *types.SavingsPot) error {
	db := GetDb()
	_, err := db.NewInsert().Model(pot).
		Returning("*").
		Exec(context.Background())
	return err
}

func UpdateSavingsPot(pot *types.SavingsPot) error {
	db := GetDb()
	now := time.Now()
	pot.ModifiedDate = &now

	_, err := db.NewUpdate().Model(pot).
		WherePK().
		OmitZero().
		Returning("*").
		Exec(context.Background())
	return err
}

func SoftDeleteSavingsPotForAccount(id int64, accountID int64) error {
	db := GetDb()
	now := time.Now()

	_, err := db.NewUpdate().
		Model((*types.SavingsPot)(nil)).
		Set("deleted_date = ?", now).
		Where("id = ?", id).
		Where("account_id = ?", accountID).
		Where("deleted_date IS NULL").
		Exec(context.Background())
	return err
}

// endregion

// ====================================================================================================
// region Savings allocations
// ====================================================================================================

func QuerySavingsAllocations(accountID int64, potID *int64) ([]types.SavingsAllocation, int, error) {
	db := GetDb()
	var allocations []types.SavingsAllocation

	query := db.NewSelect().Model(&allocations).
		Relation("SavingsPot").
		Where("sa.account_id = ?", accountID).
		Where("sa.deleted_date IS NULL").
		Order("sa.created_date DESC")

	if potID != nil {
		query = query.Where("sa.savings_pot_id = ?", *potID)
	}

	count, err := query.ScanAndCount(context.Background())
	return allocations, count, err
}

// InsertSavingsAllocationWithTransaction saves an allocation and the
// transaction that records it together, so one never exists without the other.
func InsertSavingsAllocationWithTransaction(allocation *types.SavingsAllocation, transaction *types.Transaction) error {
	return GetDb().RunInTx(context.Background(), nil, func(ctx context.Context, tx bun.Tx) error {
		if _, err := tx.NewInsert().Model(allocation).Returning("*").Exec(ctx); err != nil {
			return err
		}
		transaction.SavingsAllocationID = &allocation.ID
		_, err := tx.NewInsert().Model(transaction).Returning("*").Exec(ctx)
		return err
	})
}

// SoftDeleteSavingsAllocationForAccount deletes an allocation together with
// the transaction that records it.
func SoftDeleteSavingsAllocationForAccount(id int64, accountID int64) error {
	now := time.Now()
	return GetDb().RunInTx(context.Background(), nil, func(ctx context.Context, tx bun.Tx) error {
		if _, err := tx.NewUpdate().
			Model((*types.SavingsAllocation)(nil)).
			Set("deleted_date = ?", now).
			Where("id = ?", id).
			Where("account_id = ?", accountID).
			Where("deleted_date IS NULL").
			Exec(ctx); err != nil {
			return err
		}
		_, err := tx.NewUpdate().
			Model((*types.Transaction)(nil)).
			Set("deleted_date = ?", now).
			Where("savings_allocation_id = ?", id).
			Where("account_id = ?", accountID).
			Where("deleted_date IS NULL").
			Exec(ctx)
		return err
	})
}

// endregion

// ====================================================================================================
// region Savings summary
// ====================================================================================================

type SavingsSummary struct {
	SavingsBalance *decimal.Decimal   `json:"savings_balance"`
	TotalAllocated decimal.Decimal    `json:"total_allocated"`
	Unallocated    decimal.Decimal    `json:"unallocated"`
	Pots           []types.SavingsPot `json:"pots"`
}

func GetSavingsSummary(accountID int64) (*SavingsSummary, error) {
	db := GetDb()

	// Calculate savings balance from all savings allocations (sum of all allocation amounts)
	var savingsBalance decimal.Decimal
	err := db.NewSelect().
		Model((*types.SavingsAllocation)(nil)).
		ColumnExpr("COALESCE(SUM(amount), 0)").
		Where("account_id = ?", accountID).
		Where("deleted_date IS NULL").
		Scan(context.Background(), &savingsBalance)
	if err != nil {
		return nil, err
	}

	// Get all pots with their allocated amounts
	pots, _, err := QuerySavingsPots(accountID, nil)
	if err != nil {
		return nil, err
	}

	// Sum all allocations across all pots
	var totalAllocated decimal.Decimal
	for _, pot := range pots {
		if pot.Allocated != nil {
			totalAllocated = totalAllocated.Add(*pot.Allocated)
		}
	}

	unallocated := savingsBalance.Sub(totalAllocated)

	return &SavingsSummary{
		SavingsBalance: &savingsBalance,
		TotalAllocated: totalAllocated,
		Unallocated:    unallocated,
		Pots:           pots,
	}, nil
}

// endregion
