package db

import (
	"context"
	"log"
	"sort"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/shopspring/decimal"
	"github.com/uptrace/bun"
)

// IncomePayDate returns the date a recurring income with the given pay day is
// paid within the billing cycle that starts at cycleStart. The pay day is
// clamped to short months, the same way billing days are.
func IncomePayDate(cycleStart time.Time, billingCycleDay int, payDay int) time.Time {
	payDate := dateOnDay(cycleStart.Year(), cycleStart.Month(), payDay, cycleStart.Location())
	if payDate.Before(cycleStart) {
		payDate = ShiftCycle(cycleStart, payDay, 1)
	}
	if !payDate.Before(ShiftCycle(cycleStart, billingCycleDay, 1)) {
		// A pay day can only fall outside the cycle when the billing day is
		// clamped (for example a 31st billing day in February)
		payDate = cycleStart
	}
	return payDate
}

// incomeTransactionDate stores pay dates the same way captured transactions
// are stored: midnight UTC on the calendar date
func incomeTransactionDate(payDate time.Time) time.Time {
	return time.Date(payDate.Year(), payDate.Month(), payDate.Day(), 0, 0, 0, 0, time.UTC)
}

// RecordIncomeForCycle records a recurring income's payment for the current
// cycle unless one already exists. A payment the user deleted counts as
// existing, so a removed salary is not added back an hour later. It returns
// whether a transaction was created.
func RecordIncomeForCycle(ctx context.Context, tx bun.Tx, item types.RecurringTransaction, payDate time.Time, cycleStart time.Time, nextCycleStart time.Time) (bool, error) {
	// Serialise per item so two job runs can never record the same pay day twice
	if _, err := tx.ExecContext(ctx, "SELECT pg_advisory_xact_lock(?)", item.ID); err != nil {
		return false, err
	}

	exists, err := tx.NewSelect().
		Model((*types.Transaction)(nil)).
		Where("t.recurring_transaction_id = ?", item.ID).
		Where("t.date >= ?", incomeTransactionDate(cycleStart)).
		Where("t.date < ?", incomeTransactionDate(nextCycleStart)).
		Exists(ctx)
	if err != nil || exists {
		return false, err
	}

	recurringID := item.ID
	description := item.Description
	accountType := "checking"
	transaction := types.Transaction{
		AccountID:              item.AccountID,
		CategoryID:             item.CategoryID,
		RecurringTransactionID: &recurringID,
		Amount:                 item.Amount,
		Type:                   "income",
		Description:            &description,
		Date:                   incomeTransactionDate(payDate),
		Notes:                  item.Notes,
		AccountType:            &accountType,
	}
	if _, err := tx.NewInsert().Model(&transaction).Returning("*").Exec(ctx); err != nil {
		return false, err
	}
	return true, nil
}

// RecordDueIncome records this cycle's payment for every active recurring
// income on the account whose pay day has arrived. Pay days before the income
// was added are left alone, so adding a salary mid-month does not invent a
// payment the user may already have entered by hand.
func RecordDueIncome(accountID int64) (int, error) {
	billingCycleDay, loc := GetAccountBillingSettings(accountID)
	timeNow := time.Now().In(loc)
	cycleStart, _ := CycleBounds(billingCycleDay, timeNow)
	nextCycleStart := ShiftCycle(cycleStart, billingCycleDay, 1)

	var items []types.RecurringTransaction
	err := GetDb().NewSelect().Model(&items).
		Where("rt.account_id = ?", accountID).
		Where("rt.type = ?", "income").
		Where("rt.is_active = TRUE").
		Where("rt.deleted_date IS NULL").
		Where("rt.due_day IS NOT NULL").
		Scan(context.Background())
	if err != nil {
		return 0, err
	}

	recorded := 0
	for _, item := range items {
		payDate := IncomePayDate(cycleStart, billingCycleDay, *item.DueDay)
		addedOn := item.CreatedDate.In(loc)
		addedDay := time.Date(addedOn.Year(), addedOn.Month(), addedOn.Day(), 0, 0, 0, 0, loc)
		if timeNow.Before(payDate) || payDate.Before(addedDay) {
			continue
		}

		err := GetDb().RunInTx(context.Background(), nil, func(ctx context.Context, tx bun.Tx) error {
			created, err := RecordIncomeForCycle(ctx, tx, item, payDate, cycleStart, nextCycleStart)
			if created {
				recorded++
			}
			return err
		})
		if err != nil {
			return recorded, err
		}
	}
	return recorded, nil
}

// RecordDueIncomeForAllAccounts runs RecordDueIncome for every account with
// active recurring income. It is called on a timer, so failures are logged
// and the next account is still processed.
func RecordDueIncomeForAllAccounts() {
	var accountIDs []int64
	err := GetDb().NewSelect().
		Model((*types.RecurringTransaction)(nil)).
		ColumnExpr("DISTINCT rt.account_id").
		Where("rt.type = ?", "income").
		Where("rt.is_active = TRUE").
		Where("rt.deleted_date IS NULL").
		Scan(context.Background(), &accountIDs)
	if err != nil {
		log.Printf("Recurring income: could not list accounts: %v", err)
		return
	}

	for _, accountID := range accountIDs {
		if recorded, err := RecordDueIncome(accountID); err != nil {
			log.Printf("Recurring income: account %d failed: %v", accountID, err)
		} else if recorded > 0 {
			log.Printf("Recurring income: recorded %d payment(s) for account %d", recorded, accountID)
		}
	}
}

type UpcomingBill struct {
	ID          int64           `json:"id"`
	Name        string          `json:"name"`
	Amount      decimal.Decimal `json:"amount"`
	DueDate     time.Time       `json:"due_date"`
	Category    string          `json:"category,omitempty"`
	IsRecurring bool            `json:"is_recurring"`
}

type UpcomingBills struct {
	Bills    []UpcomingBill  `json:"bills"`
	TotalDue decimal.Decimal `json:"total_due"`
	Count    int             `json:"count"`
}

// GetUpcomingBills lists the bills not yet captured this billing cycle,
// earliest due first. Bills without a due day are listed last.
func GetUpcomingBills(accountID int64) (*UpcomingBills, error) {
	items, _, err := QueryRecurringTransactions(RecurringTransactionFilters{AccountID: accountID, ActiveOnly: true})
	if err != nil {
		return nil, err
	}
	billingCycleDay, loc := GetAccountBillingSettings(accountID)
	cycleStart, _ := CycleBounds(billingCycleDay, time.Now().In(loc))
	lastDay := ShiftCycle(cycleStart, billingCycleDay, 1).AddDate(0, 0, -1)

	result := &UpcomingBills{Bills: []UpcomingBill{}, TotalDue: decimal.Zero}
	for _, item := range items {
		if item.Type != "expense" || item.TriggeredThisPeriod {
			continue
		}
		dueDate := lastDay
		if item.DueDay != nil {
			dueDate = IncomePayDate(cycleStart, billingCycleDay, *item.DueDay)
		}
		bill := UpcomingBill{ID: item.ID, Name: item.Description, Amount: item.Amount, DueDate: dueDate, IsRecurring: true}
		if item.Category != nil {
			bill.Category = item.Category.Name
		}
		result.Bills = append(result.Bills, bill)
		result.TotalDue = result.TotalDue.Add(item.Amount)
	}
	sort.SliceStable(result.Bills, func(i, j int) bool { return result.Bills[i].DueDate.Before(result.Bills[j].DueDate) })
	result.Count = len(result.Bills)
	return result, nil
}
