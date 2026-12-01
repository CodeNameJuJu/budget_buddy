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

// OnboardingIncome is the take-home pay entered on the payday step. It becomes
// a recurring income paid on the billing day.
type OnboardingIncome struct {
	Amount decimal.Decimal
	// Record this month's payment straight away, since the month starts on payday
	AlreadyPaid bool
}

type OnboardingSetup struct {
	BillingCycleDay int
	Categories      []OnboardingCategory
	Bills           []OnboardingBill
	Income          *OnboardingIncome
}

// OnboardingIncomeCategory is the income category take-home pay is filed under
const OnboardingIncomeCategory = "Salary"

// CompleteOnboarding saves everything chosen in the setup wizard in one
// database transaction: the billing day, the categories, a monthly budget for
// each expense category that has bills or a limit, and the bills as recurring
// items on those budgets. A budget with bills is sized from them, matching how
// budget amounts are kept in sync with recurring expenses afterwards.
func CompleteOnboarding(accountID int64, userID int64, setup OnboardingSetup) error {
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
		var salaryCategoryID *int64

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
			if item.Type == "income" && item.Name == OnboardingIncomeCategory {
				salaryCategoryID = &category.ID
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
					BudgetID:    &budget.ID,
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

		if setup.Income == nil {
			return nil
		}
		return createOnboardingIncome(ctx, tx, accountID, userID, setup, salaryCategoryID, periodStart)
	})
}

// createOnboardingIncome saves take-home pay as a recurring income on the
// billing day, filed under the Salary category (created if it was not picked)
func createOnboardingIncome(ctx context.Context, tx bun.Tx, accountID int64, userID int64, setup OnboardingSetup, salaryCategoryID *int64, cycleStart time.Time) error {
	if salaryCategoryID == nil {
		category := types.Category{AccountID: accountID, Name: OnboardingIncomeCategory, Type: "income"}
		if _, err := tx.NewInsert().Model(&category).Returning("*").Exec(ctx); err != nil {
			return err
		}
		salaryCategoryID = &category.ID
	}

	payDay := setup.BillingCycleDay
	income := types.RecurringTransaction{
		AccountID:    accountID,
		CategoryID:   salaryCategoryID,
		Amount:       setup.Income.Amount,
		Type:         "income",
		Description:  OnboardingIncomeCategory,
		DueDay:       &payDay,
		IsActive:     true,
		EarnerUserID: &userID,
	}
	if _, err := tx.NewInsert().Model(&income).Returning("*").Exec(ctx); err != nil {
		return err
	}

	if !setup.Income.AlreadyPaid {
		return nil
	}
	nextCycleStart := ShiftCycle(cycleStart, setup.BillingCycleDay, 1)
	_, err := RecordIncomeForCycle(ctx, tx, income, cycleStart, cycleStart, nextCycleStart)
	return err
}
