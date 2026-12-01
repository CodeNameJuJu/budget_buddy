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
		pots[i].MonthlyNeeded = monthlyNeeded(pots[i], time.Now())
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

// UpdateSavingsPot writes every editable column, so clearing an optional field
// such as the target is saved too
func UpdateSavingsPot(pot *types.SavingsPot) error {
	timeNow := time.Now()
	pot.ModifiedDate = &timeNow
	_, err := GetDb().NewUpdate().Model(pot).
		Column("name", "icon", "colour", "target", "contribution", "contribution_period", "target_date", "modified_date").
		WherePK().
		Where("account_id = ?", pot.AccountID).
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
	SavingsBalance *decimal.Decimal   `json:"savings_balance"` // Entered by the user; nil until set
	TotalAllocated decimal.Decimal    `json:"total_allocated"`
	Unallocated    *decimal.Decimal   `json:"unallocated"` // Balance minus pots; nil until a balance is set
	Pots           []types.SavingsPot `json:"pots"`
}

// GetSavingsSummary compares the savings balance the user entered (what is
// actually in their savings account) with what is in their pots. Unallocated
// is money in savings that no pot is holding yet; it is empty until a balance
// has been entered.
func GetSavingsSummary(accountID int64) (*SavingsSummary, error) {
	var account types.Account
	err := GetDb().NewSelect().Model(&account).Column("savings_balance").Where("a.id = ?", accountID).Scan(context.Background())
	if err != nil {
		return nil, err
	}

	pots, _, err := QuerySavingsPots(accountID, nil)
	if err != nil {
		return nil, err
	}
	totalAllocated := decimal.Zero
	for _, pot := range pots {
		if pot.Allocated != nil {
			totalAllocated = totalAllocated.Add(*pot.Allocated)
		}
	}

	summary := &SavingsSummary{
		SavingsBalance: account.SavingsBalance,
		TotalAllocated: totalAllocated,
		Pots:           pots,
	}
	if account.SavingsBalance != nil {
		unallocated := account.SavingsBalance.Sub(totalAllocated)
		summary.Unallocated = &unallocated
	}
	return summary, nil
}

// SetSavingsBalance records what is in the user's savings account. Nil clears it.
func SetSavingsBalance(accountID int64, balance *decimal.Decimal) error {
	_, err := GetDb().NewUpdate().
		Model((*types.Account)(nil)).
		Set("savings_balance = ?", balance).
		Set("modified_date = ?", time.Now()).
		Where("id = ?", accountID).
		Exec(context.Background())
	return err
}

// monthlyNeeded spreads what is left to save over the whole months until the
// target date (at least one), so "R 20 000 by December" becomes a monthly amount
func monthlyNeeded(pot types.SavingsPot, timeNow time.Time) *decimal.Decimal {
	if pot.Target == nil || pot.TargetDate == nil {
		return nil
	}
	allocated := decimal.Zero
	if pot.Allocated != nil {
		allocated = *pot.Allocated
	}
	remaining := pot.Target.Sub(allocated)
	if !remaining.IsPositive() {
		zero := decimal.Zero
		return &zero
	}
	months := (pot.TargetDate.Year()-timeNow.Year())*12 + int(pot.TargetDate.Month()-timeNow.Month())
	if months < 1 {
		months = 1
	}
	needed := remaining.Div(decimal.NewFromInt(int64(months))).Round(2)
	return &needed
}

// endregion
