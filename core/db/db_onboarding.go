package db

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/shopspring/decimal"
	"github.com/uptrace/bun"
)

// ErrOnboardingCompleted is returned when setup has already been completed or
// skipped for the account, so a repeated submit cannot create duplicates.
var ErrOnboardingCompleted = errors.New("onboarding already completed")

type OnboardingCategory struct {
	Name   string
	Type   string
	Icon   *string
	Colour *string
	// Optional monthly spending limit, used when the category has no bills
	Limit *decimal.Decimal
}

type OnboardingBill struct {
	Description  string
	Amount       decimal.Decimal
	DueDay       *int
	CategoryName string
}

type OnboardingSetup struct {
	BillingCycleDay int
	Categories      []OnboardingCategory
	Bills           []OnboardingBill
}

// CompleteOnboarding saves everything chosen in the setup wizard in one
// database transaction: the billing day, the categories, a monthly budget for
// each expense category that has bills or a limit, and the bills as recurring
// items on those budgets. A budget with bills is sized from them, matching how
// budget amounts are kept in sync with recurring expenses afterwards.
func CompleteOnboarding(accountID int64, setup OnboardingSetup) error {
	return GetDb().RunInTx(context.Background(), nil, func(ctx context.Context, tx bun.Tx) error {
		// Claim the account first so a double submit cannot run twice
		var claimedID int64
		err := tx.NewUpdate().
			Model((*types.Account)(nil)).
			Set("onboarding_completed_at = ?", time.Now()).
			Set("billing_cycle_day = ?", setup.BillingCycleDay).
			Set("modified_date = ?", time.Now()).
			Where("id = ?", accountID).
			Where("onboarding_completed_at IS NULL").
			Returning("id").
			Scan(ctx, &claimedID)
		if errors.Is(err, sql.ErrNoRows) {
			return ErrOnboardingCompleted
		}
		if err != nil {
			return err
		}

		billsByCategory := map[string][]OnboardingBill{}
		for _, bill := range setup.Bills {
			billsByCategory[bill.CategoryName] = append(billsByCategory[bill.CategoryName], bill)
		}

		_, loc := GetAccountBillingSettings(accountID)
		periodStart, _ := CycleBounds(setup.BillingCycleDay, time.Now().In(loc))

		for _, item := range setup.Categories {
			category := types.Category{
				AccountID: accountID,
				Name:      item.Name,
				Type:      item.Type,
				Icon:      item.Icon,
				Colour:    item.Colour,
			}
			if _, err := tx.NewInsert().Model(&category).Returning("*").Exec(ctx); err != nil {
				return err
			}

			bills := billsByCategory[item.Name]
			if item.Type != "expense" || (len(bills) == 0 && item.Limit == nil) {
				continue
			}

			amount := decimal.Zero
			if item.Limit != nil {
				amount = *item.Limit
			}
			if len(bills) > 0 {
				amount = decimal.Zero
				for _, bill := range bills {
					amount = amount.Add(bill.Amount)
				}
			}

			budget := types.Budget{
				AccountID:  accountID,
				CategoryID: category.ID,
				Name:       item.Name,
				Amount:     amount,
				Period:     "monthly",
				StartDate:  periodStart,
			}
			if _, err := tx.NewInsert().Model(&budget).Returning("*").Exec(ctx); err != nil {
				return err
			}

			for _, bill := range bills {
				recurring := types.RecurringTransaction{
					AccountID:   accountID,
					BudgetID:    budget.ID,
					CategoryID:  &category.ID,
					Amount:      bill.Amount,
					Type:        "expense",
					Description: bill.Description,
					DueDay:      bill.DueDay,
					IsActive:    true,
				}
				if _, err := tx.NewInsert().Model(&recurring).Returning("*").Exec(ctx); err != nil {
					return err
				}
			}
		}

		return nil
	})
}
