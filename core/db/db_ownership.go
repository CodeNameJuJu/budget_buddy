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

// CategoryTypeForAccount returns the type ("income" or "expense") of one of
// the account's categories, or an error when the account has no such category.
func CategoryTypeForAccount(categoryID int64, accountID int64) (string, error) {
	var category types.Category
	err := GetDb().NewSelect().
		Model(&category).
		Column("type").
		Where("cat.id = ?", categoryID).
		Where("cat.account_id = ?", accountID).
		Where("cat.deleted_date IS NULL").
		Scan(context.Background())
	return category.Type, err
}

// UserBelongsToAccount reports whether a user is the owner or a partner on an
// account, so an earner can only be someone who shares the account.
func UserBelongsToAccount(userID int64, accountID int64) (bool, error) {
	return GetDb().NewSelect().
		Model((*types.Account)(nil)).
		Where("a.id = ?", accountID).
		Where("(a.user_id = ? OR ? = ANY(COALESCE(a.user_ids, ARRAY[]::BIGINT[])))", userID, userID).
		Where("a.deleted_date IS NULL").
		Exists(context.Background())
}
