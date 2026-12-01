package db

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
)

func QueryAccounts(accountID *int64, userID *int64) ([]types.Account, int, error) {
	db := GetDb()
	var accounts []types.Account

	query := db.NewSelect().Model(&accounts).
		Where("a.deleted_date IS NULL").
		Order("a.name ASC")

	if accountID != nil {
		query = query.Where("a.id = ?", *accountID)
	}

	if userID != nil {
		query = query.Where("(a.user_id = ? OR ? = ANY(COALESCE(a.user_ids, ARRAY[]::BIGINT[])))", *userID, *userID)
	}

	count, err := query.ScanAndCount(context.Background())
	if err != nil {
		return nil, 0, err
	}

	return accounts, count, nil
}

func InsertAccount(account *types.Account) error {
	db := GetDb()
	_, err := db.NewInsert().Model(account).
		Returning("*").
		Exec(context.Background())
	return err
}

func GetAccountIDForUser(userID int64) (int64, error) {
	db := GetDb()
	ctx := context.Background()

	var account types.Account
	err := db.NewSelect().
		Model(&account).
		Column("id").
		Where("(user_id = ? OR ? = ANY(COALESCE(user_ids, ARRAY[]::BIGINT[])))", userID, userID).
		Where("deleted_date IS NULL").
		Order("id ASC").
		Limit(1).
		Scan(ctx)
	if err == nil {
		return account.ID, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return 0, err
	}

	var mergeToken types.AccountMergeToken
	err = db.NewSelect().
		Model(&mergeToken).
		Column("from_user_id").
		Where("to_user_id = ?", userID).
		Where("status = ?", "accepted").
		OrderExpr("COALESCE(accepted_at, created_date) DESC").
		Limit(1).
		Scan(ctx)
	if err != nil {
		return 0, err
	}

	err = db.NewSelect().
		Model(&account).
		Column("id").
		Where("(user_id = ? OR ? = ANY(COALESCE(user_ids, ARRAY[]::BIGINT[])))", mergeToken.FromUserID, mergeToken.FromUserID).
		Where("deleted_date IS NULL").
		Order("id ASC").
		Limit(1).
		Scan(ctx)
	if err != nil {
		return 0, err
	}

	return account.ID, nil
}

func UpdateAccount(account *types.Account) error {
	db := GetDb()
	now := time.Now()
	account.ModifiedDate = &now

	_, err := db.NewUpdate().Model(account).
		WherePK().
		OmitZero().
		Returning("*").
		Exec(context.Background())
	return err
}

// AccountMember is a person who shares an account, shown as the earner of
// recurring income
type AccountMember struct {
	ID        int64   `json:"id"`
	FirstName *string `json:"first_name,omitempty"`
	LastName  *string `json:"last_name,omitempty"`
	Email     string  `json:"email"`
	IsOwner   bool    `json:"is_owner"` // Created the account, or took it over
	// Profile picture, if they uploaded one
	ProfilePictureURL *string `json:"profile_picture_url,omitempty"`
}

// QueryAccountMembers lists the owner and partners of an account
func QueryAccountMembers(accountID int64) ([]AccountMember, error) {
	var members []AccountMember
	err := GetDb().NewSelect().
		TableExpr("users AS u").
		ColumnExpr("u.id, u.first_name, u.last_name, u.email, u.profile_picture_url, (a.user_id = u.id) AS is_owner").
		Join("JOIN accounts AS a ON (a.user_id = u.id OR u.id = ANY(COALESCE(a.user_ids, ARRAY[]::BIGINT[])))").
		Where("a.id = ?", accountID).
		Where("a.deleted_date IS NULL").
		GroupExpr("u.id, u.first_name, u.last_name, u.email, u.profile_picture_url, a.user_id").
		OrderExpr("(a.user_id = u.id) DESC, u.id ASC").
		Scan(context.Background(), &members)
	return members, err
}
