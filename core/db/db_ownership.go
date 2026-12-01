package db

import (
	"context"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
)

// recordBelongsToAccount reports whether a live (not soft-deleted) row of the
// model's table has the ID and is owned by the account. Requests use it to
// stop records being linked to, or written into, another account's data.
func recordBelongsToAccount(model interface{}, id int64, accountID int64) (bool, error) {
	return GetDb().NewSelect().
		Model(model).
		Where("?TableAlias.id = ?", id).
		Where("?TableAlias.account_id = ?", accountID).
		Where("?TableAlias.deleted_date IS NULL").
		Exists(context.Background())
}

func CategoryBelongsToAccount(categoryID int64, accountID int64) (bool, error) {
	return recordBelongsToAccount((*types.Category)(nil), categoryID, accountID)
}

func BudgetBelongsToAccount(budgetID int64, accountID int64) (bool, error) {
	return recordBelongsToAccount((*types.Budget)(nil), budgetID, accountID)
}

func SavingsPotBelongsToAccount(potID int64, accountID int64) (bool, error) {
	return recordBelongsToAccount((*types.SavingsPot)(nil), potID, accountID)
}

func CreditPotBelongsToAccount(potID int64, accountID int64) (bool, error) {
	return recordBelongsToAccount((*types.CreditPot)(nil), potID, accountID)
}

func SavingsGoalBelongsToAccount(goalID int64, accountID int64) (bool, error) {
	return recordBelongsToAccount((*types.SavingsGoal)(nil), goalID, accountID)
}
