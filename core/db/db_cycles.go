package db

import (
	"time"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/shopspring/decimal"
)

// dateOnDay returns midnight on the given day of a month, clamped to the last
// day of that month so a billing day of 29-31 lands on the 28th, 29th or 30th
// in shorter months instead of rolling over into the next month.
func dateOnDay(year int, month time.Month, day int, loc *time.Location) time.Time {
	lastDay := time.Date(year, month+1, 0, 0, 0, 0, 0, loc).Day()
	if day > lastDay {
		day = lastDay
	}
	return time.Date(year, month, day, 0, 0, 0, 0, loc)
}

// ShiftCycle moves a cycle start by a number of months, keeping it on the
// billing day (clamped to the length of each month).
func ShiftCycle(cycleStart time.Time, billingCycleDay int, months int) time.Time {
	firstOfMonth := time.Date(cycleStart.Year(), cycleStart.Month()+time.Month(months), 1, 0, 0, 0, 0, cycleStart.Location())
	return dateOnDay(firstOfMonth.Year(), firstOfMonth.Month(), billingCycleDay, cycleStart.Location())
}

// CycleBounds returns the start and the inclusive end of the billing cycle
// that contains the moment, in the moment's timezone.
func CycleBounds(billingCycleDay int, moment time.Time) (time.Time, time.Time) {
	start := dateOnDay(moment.Year(), moment.Month(), billingCycleDay, moment.Location())
	if moment.Before(start) {
		start = ShiftCycle(start, billingCycleDay, -1)
	}
	return start, ShiftCycle(start, billingCycleDay, 1).Add(-time.Nanosecond)
}

// CurrentBillingCycle returns the account's current billing cycle in the
// account's timezone, with an inclusive end.
func CurrentBillingCycle(accountID int64) (time.Time, time.Time) {
	billingCycleDay, loc := GetAccountBillingSettings(accountID)
	return CycleBounds(billingCycleDay, time.Now().In(loc))
}

// monthlyBudgetAmount converts a budget's amount to its monthly equivalent so
// weekly, monthly and yearly budgets can be added together.
func monthlyBudgetAmount(budget types.Budget) decimal.Decimal {
	switch budget.Period {
	case "weekly":
		return budget.Amount.Mul(decimal.NewFromInt(52)).Div(decimal.NewFromInt(12))
	case "yearly":
		return budget.Amount.Div(decimal.NewFromInt(12))
	default:
		return budget.Amount
	}
}
