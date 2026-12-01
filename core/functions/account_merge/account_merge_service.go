package account_merge

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"strings"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/uptrace/bun"
)

const (
	MergeTokenExpiry = 7 * 24 * time.Hour // 7 days
)

type AccountMergeService struct{}

func NewAccountMergeService() *AccountMergeService {
	return &AccountMergeService{}
}

// CreateMergeToken creates a token for merging accounts
func (s *AccountMergeService) CreateMergeToken(userID int, partnerEmail string) (*types.AccountMergeToken, error) {
	database := db.GetDb()
	if database == nil {
		return nil, fmt.Errorf("database not connected")
	}

	// Get current user's email and account
	var user types.User
	err := database.NewSelect().
		Model(&user).
		Where("id = ?", userID).
		Scan(context.Background())
	if err != nil {
		return nil, fmt.Errorf("user not found: %w", err)
	}

	partnerEmail = strings.TrimSpace(partnerEmail)
	if strings.EqualFold(partnerEmail, user.Email) {
		return nil, fmt.Errorf("you cannot invite yourself")
	}

	userAccountID, err := db.GetAccountIDForUser(int64(userID))
	if err != nil {
		return nil, fmt.Errorf("user account not found: %w", err)
	}

	// The partner may not have registered yet. The invite then waits for them
	// and is linked to their user when they accept it. The reply is the same
	// either way, so inviting cannot be used to find out who has an account.
	var toUserID *int
	var partnerUser types.User
	err = database.NewSelect().
		Model(&partnerUser).
		Where("LOWER(email) = LOWER(?)", partnerEmail).
		Scan(context.Background())
	if err == nil {
		if partnerAccountID, err := db.GetAccountIDForUser(int64(partnerUser.ID)); err == nil && partnerAccountID == userAccountID {
			return nil, fmt.Errorf("you already share an account with this person")
		}
		toUserID = &partnerUser.ID
	}

	// Generate token
	token, err := s.generateSecureToken(32)
	if err != nil {
		return nil, fmt.Errorf("failed to generate token: %w", err)
	}

	// Create merge token
	mergeToken := &types.AccountMergeToken{
		FromUserID: userID,
		FromEmail:  user.Email,
		ToUserID:   toUserID,
		ToEmail:    partnerEmail,
		Token:      token,
		Status:     "pending",
		ExpiresAt:  time.Now().Add(MergeTokenExpiry),
	}

	err = database.NewInsert().Model(mergeToken).Returning("*").Scan(context.Background())
	if err != nil {
		return nil, fmt.Errorf("failed to create merge token: %w", err)
	}

	return mergeToken, nil
}

// AcceptMerge accepts a merge request and merges the accounts
func (s *AccountMergeService) AcceptMerge(userID int, token string) error {
	database := db.GetDb()
	if database == nil {
		return fmt.Errorf("database not connected")
	}

	// Find and validate merge token
	var mergeToken types.AccountMergeToken
	err := database.NewSelect().
		Model(&mergeToken).
		Where("token = ? AND status = ? AND expires_at > ?", token, "pending", time.Now()).
		Scan(context.Background())

	if err != nil {
		return fmt.Errorf("invalid or expired merge token: %w", err)
	}

	// Verify that the token is for this user
	if mergeToken.ToUserID != nil && *mergeToken.ToUserID != userID {
		return fmt.Errorf("merge token is not for this user")
	}

	// Verify email matches
	var user types.User
	err = database.NewSelect().
		Model(&user).
		Where("id = ?", userID).
		Scan(context.Background())
	if err != nil {
		return fmt.Errorf("user not found: %w", err)
	}

	if strings.ToLower(strings.TrimSpace(user.Email)) != strings.ToLower(strings.TrimSpace(mergeToken.ToEmail)) {
		return fmt.Errorf("email does not match merge token")
	}

	fromAccountID, err := db.GetAccountIDForUser(int64(mergeToken.FromUserID))
	if err != nil {
		return fmt.Errorf("from account not found: %w", err)
	}

	toAccountID, err := db.GetAccountIDForUser(int64(userID))
	if err != nil {
		return fmt.Errorf("to account not found: %w", err)
	}

	if fromAccountID == toAccountID {
		err = s.addUserToAccountMembers(fromAccountID, int64(userID))
		if err != nil {
			return fmt.Errorf("failed to add recipient to account members: %w", err)
		}

		now := time.Now()
		_, err = database.NewUpdate().
			Model(&mergeToken).
			Set("status = ?", "accepted").
			Set("to_user_id = ?", userID).
			Set("accepted_at = ?", now).
			Where("id = ?", mergeToken.ID).
			Exec(context.Background())
		if err != nil {
			return fmt.Errorf("failed to update merge token: %w", err)
		}

		return nil
	}

	// Merge accounts: update all data from toAccount to fromAccount in a transaction
	txErr := database.RunInTx(context.Background(), nil, func(ctx context.Context, tx bun.Tx) error {
		// Update transactions
		_, err := tx.NewUpdate().
			Model((*types.Transaction)(nil)).
			Set("account_id = ?", fromAccountID).
			Where("account_id = ?", toAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to merge transactions: %w", err)
		}

		// Update budgets
		_, err = tx.NewUpdate().
			Model((*types.Budget)(nil)).
			Set("account_id = ?", fromAccountID).
			Where("account_id = ?", toAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to merge budgets: %w", err)
		}

		// Update recurring transactions
		_, err = tx.NewUpdate().
			Model((*types.RecurringTransaction)(nil)).
			Set("account_id = ?", fromAccountID).
			Where("account_id = ?", toAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to merge recurring transactions: %w", err)
		}

		// Update categories
		_, err = tx.NewUpdate().
			Model((*types.Category)(nil)).
			Set("account_id = ?", fromAccountID).
			Where("account_id = ?", toAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to merge categories: %w", err)
		}

		// Update savings goals
		_, err = tx.NewUpdate().
			Model((*types.SavingsGoal)(nil)).
			Set("account_id = ?", fromAccountID).
			Where("account_id = ?", toAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to merge savings goals: %w", err)
		}

		// Update goal contributions
		_, err = tx.NewUpdate().
			Model((*types.GoalContribution)(nil)).
			Set("account_id = ?", fromAccountID).
			Where("account_id = ?", toAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to merge goal contributions: %w", err)
		}

		// Update savings pots
		_, err = tx.NewUpdate().
			Model((*types.SavingsPot)(nil)).
			Set("account_id = ?", fromAccountID).
			Where("account_id = ?", toAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to merge savings pots: %w", err)
		}

		// Update savings allocations
		_, err = tx.NewUpdate().
			Model((*types.SavingsAllocation)(nil)).
			Set("account_id = ?", fromAccountID).
			Where("account_id = ?", toAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to merge savings allocations: %w", err)
		}

		// Update credit pots
		_, err = tx.NewUpdate().
			Model((*types.CreditPot)(nil)).
			Set("account_id = ?", fromAccountID).
			Where("account_id = ?", toAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to merge credit pots: %w", err)
		}

		// Update credit payments
		_, err = tx.NewUpdate().
			Model((*types.CreditPayment)(nil)).
			Set("account_id = ?", fromAccountID).
			Where("account_id = ?", toAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to merge credit payments: %w", err)
		}

		// Update alerts
		_, err = tx.NewUpdate().
			Model((*types.Alert)(nil)).
			Set("account_id = ?", fromAccountID).
			Where("account_id = ?", toAccountID).
			// An event both accounts were alerted about keeps the shared account's alert
			Where("dedupe_key IS NULL OR dedupe_key NOT IN (SELECT dedupe_key FROM alerts WHERE account_id = ? AND dedupe_key IS NOT NULL)", fromAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to merge alerts: %w", err)
		}

		// Update dashboard layouts
		_, err = tx.NewUpdate().
			Model((*types.DashboardLayout)(nil)).
			Set("account_id = ?", fromAccountID).
			Where("account_id = ?", toAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to merge dashboard layouts: %w", err)
		}

		// Update alert preferences
		_, err = tx.NewUpdate().
			Model((*types.AlertPreference)(nil)).
			Set("account_id = ?", fromAccountID).
			Where("account_id = ?", toAccountID).
			// Settings are one per type, so the shared account's own choices win
			Where("type NOT IN (SELECT type FROM alert_preferences WHERE account_id = ?)", fromAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to merge alert preferences: %w", err)
		}

		// Add recipient to account members
		_, err = tx.NewRaw(`
			UPDATE accounts
			SET user_ids = (
				SELECT ARRAY(
					SELECT DISTINCT member_id
					FROM unnest(COALESCE(user_ids, ARRAY[]::BIGINT[]) || ARRAY[?]::BIGINT[]) AS member_id
				)
			),
			modified_date = ?
			WHERE id = ?
		`, userID, time.Now(), fromAccountID).Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to update account members: %w", err)
		}

		// Map recipient user to source account owner for shared-account resolution
		_, err = tx.NewUpdate().
			Model((*types.Account)(nil)).
			Set("user_id = ?", mergeToken.FromUserID).
			Set("deleted_date = ?", time.Now()).
			Set("modified_date = ?", time.Now()).
			Where("id = ?", toAccountID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to remap recipient account: %w", err)
		}

		// Keep recipient user active and linked through accepted merge token
		_, err = tx.NewUpdate().
			Model((*types.User)(nil)).
			Set("updated_at = ?", time.Now()).
			Where("id = ?", userID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to update recipient user: %w", err)
		}

		// Update merge token status
		now := time.Now()
		_, err = tx.NewUpdate().
			Model(&mergeToken).
			Set("status = ?", "accepted").
			Set("to_user_id = ?", userID).
			Set("accepted_at = ?", now).
			Where("id = ?", mergeToken.ID).
			Exec(ctx)
		if err != nil {
			return fmt.Errorf("failed to update merge token: %w", err)
		}

		return nil
	})
	if txErr != nil {
		return txErr
	}

	return nil
}

// GetPendingMergeTokens gets pending merge tokens for a user
func (s *AccountMergeService) GetPendingMergeTokens(userID int) ([]types.AccountMergeToken, error) {
	database := db.GetDb()
	if database == nil {
		return nil, fmt.Errorf("database not connected")
	}

	// Get user email
	var user types.User
	err := database.NewSelect().
		Model(&user).
		Where("id = ?", userID).
		Scan(context.Background())
	if err != nil {
		return nil, fmt.Errorf("user not found: %w", err)
	}

	// Get pending tokens where user is the recipient
	var tokens []types.AccountMergeToken
	err = database.NewSelect().
		Model(&tokens).
		Where("LOWER(to_email) = LOWER(?) AND status = ? AND expires_at > ?", user.Email, "pending", time.Now()).
		Order("created_date DESC").
		Scan(context.Background())

	if err != nil {
		return nil, fmt.Errorf("failed to get pending merge tokens: %w", err)
	}

	return tokens, nil
}

// Helper function to generate secure token
func (s *AccountMergeService) generateSecureToken(length int) (string, error) {
	bytes := make([]byte, length)
	if _, err := rand.Read(bytes); err != nil {
		return "", fmt.Errorf("failed to generate secure token: %w", err)
	}
	return base64.URLEncoding.EncodeToString(bytes), nil
}

func (s *AccountMergeService) addUserToAccountMembers(accountID int64, userID int64) error {
	database := db.GetDb()
	if database == nil {
		return fmt.Errorf("database not connected")
	}

	_, err := database.NewRaw(`
		UPDATE accounts
		SET user_ids = (
			SELECT ARRAY(
				SELECT DISTINCT member_id
				FROM unnest(COALESCE(user_ids, ARRAY[]::BIGINT[]) || ARRAY[?]::BIGINT[]) AS member_id
			)
		),
		modified_date = ?
		WHERE id = ?
	`, userID, time.Now(), accountID).Exec(context.Background())
	if err != nil {
		return err
	}

	return nil
}
