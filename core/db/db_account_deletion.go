package db

import (
	"context"
	"database/sql"
	"fmt"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/uptrace/bun"
)

// accountDataTables lists the tables holding an account's data, ordered so
// that rows are deleted before the rows they reference
var accountDataTables = []string{
	"transactions",
	"goal_contributions",
	"savings_allocations",
	"credit_payments",
	"recurring_transactions",
	"budgets",
	"alerts",
	"alert_preferences",
	"alert_rules",
	"dashboard_layouts",
	"savings_goals",
	"savings_pots",
	"credit_pots",
	"categories",
	"shared_accounts",
}

// AccountDeletionResult says what happened to each account the user was on
type AccountDeletionResult struct {
	DeletedAccounts int `json:"deleted_accounts"` // Accounts only this user used, deleted with all their data
	LeftAccounts    int `json:"left_accounts"`    // Shared accounts the user left; their partners keep them
}

// tablesWithColumn lists the tables in the current schema that have a column,
// so data in tables added later is not missed
func tablesWithColumn(ctx context.Context, tx bun.Tx, column string) ([]string, error) {
	var tables []string
	err := tx.NewRaw(`
		SELECT c.table_name FROM information_schema.columns c
		JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
		WHERE c.table_schema = current_schema() AND c.column_name = ? AND t.table_type = 'BASE TABLE'
	`, column).Scan(ctx, &tables)
	return tables, err
}

func tableExists(ctx context.Context, tx bun.Tx, table string) (bool, error) {
	var exists bool
	err := tx.NewRaw("SELECT to_regclass(?) IS NOT NULL", table).Scan(ctx, &exists)
	return exists, err
}

// purgeAccount permanently deletes an account and everything stored on it:
// the known tables first, in an order the foreign keys allow, then any other
// table with an account_id column
func purgeAccount(ctx context.Context, tx bun.Tx, accountID int64) error {
	done := map[string]bool{"accounts": true}
	for _, table := range accountDataTables {
		done[table] = true
		exists, err := tableExists(ctx, tx, table)
		if err != nil {
			return err
		}
		if !exists {
			continue
		}
		if _, err := tx.ExecContext(ctx, "DELETE FROM ? WHERE account_id = ?", bun.Ident(table), accountID); err != nil {
			return fmt.Errorf("deleting %s: %w", table, err)
		}
	}

	others, err := tablesWithColumn(ctx, tx, "account_id")
	if err != nil {
		return err
	}
	for _, table := range others {
		if done[table] {
			continue
		}
		if _, err := tx.ExecContext(ctx, "DELETE FROM ? WHERE account_id = ?", bun.Ident(table), accountID); err != nil {
			return fmt.Errorf("deleting %s: %w", table, err)
		}
	}

	_, err = tx.ExecContext(ctx, "DELETE FROM accounts WHERE id = ?", accountID)
	return err
}

// leaveAccount removes a user from a shared account. The partners keep the
// account and its data; if the user owned it, ownership passes to a partner.
func leaveAccount(ctx context.Context, tx bun.Tx, account types.Account, userID int64, newOwnerID int64) error {
	_, err := tx.ExecContext(ctx, `
		UPDATE accounts
		SET user_ids = array_remove(COALESCE(user_ids, ARRAY[]::BIGINT[]), ?::BIGINT),
		    user_id = CASE WHEN user_id = ? THEN ? ELSE user_id END,
		    modified_date = CURRENT_TIMESTAMP
		WHERE id = ?
	`, userID, userID, newOwnerID, account.ID)
	if err != nil {
		return err
	}

	// Income stays on the shared account, just without a named earner
	_, err = tx.ExecContext(ctx, `
		UPDATE recurring_transactions SET earner_user_id = NULL
		WHERE account_id = ? AND earner_user_id = ?
	`, account.ID, userID)
	return err
}

// DeleteUserAndData permanently deletes a user. Accounts only they use are
// deleted with all their data; shared accounts are left to the partners.
// Everything happens in one database transaction, so a failure deletes
// nothing.
func DeleteUserAndData(userID int64) (AccountDeletionResult, error) {
	var result AccountDeletionResult
	err := GetDb().RunInTx(context.Background(), &sql.TxOptions{}, func(ctx context.Context, tx bun.Tx) error {
		var accounts []types.Account
		err := tx.NewSelect().Model(&accounts).
			Where("a.user_id = ? OR ? = ANY(COALESCE(a.user_ids, ARRAY[]::BIGINT[]))", userID, userID).
			For("UPDATE").
			Scan(ctx)
		if err != nil {
			return err
		}

		for _, account := range accounts {
			var partners []int64
			for _, memberID := range append([]int64{account.UserID}, account.UserIDs...) {
				if memberID != userID && memberID != 0 {
					partners = append(partners, memberID)
				}
			}

			if len(partners) == 0 {
				if err := purgeAccount(ctx, tx, account.ID); err != nil {
					return err
				}
				result.DeletedAccounts++
				continue
			}
			if err := leaveAccount(ctx, tx, account, userID, partners[0]); err != nil {
				return err
			}
			if account.DeletedDate == nil {
				result.LeftAccounts++
			}
		}

		// Sessions, tokens, layouts and anything else keyed by the user
		tables, err := tablesWithColumn(ctx, tx, "user_id")
		if err != nil {
			return err
		}
		for _, table := range tables {
			if table == "users" || table == "accounts" {
				continue
			}
			if _, err := tx.ExecContext(ctx, "DELETE FROM ? WHERE user_id = ?", bun.Ident(table), userID); err != nil {
				return fmt.Errorf("deleting %s: %w", table, err)
			}
		}

		// Invites sent to or from the user
		if _, err := tx.ExecContext(ctx, `
			DELETE FROM account_merge_tokens
			WHERE from_user_id = ? OR to_user_id = ? OR LOWER(to_email) = (SELECT LOWER(email) FROM users WHERE id = ?)
		`, userID, userID, userID); err != nil {
			return err
		}

		_, err = tx.ExecContext(ctx, "DELETE FROM users WHERE id = ?", userID)
		return err
	})
	return result, err
}
