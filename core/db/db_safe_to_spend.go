package db

import (
	"context"
	"math"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/shopspring/decimal"
)

type ExpectedIncome struct {
	Description string          `json:"description"`
	Amount      decimal.Decimal `json:"amount"`
	PayDate     time.Time       `json:"pay_date"`
}

// SafeToSpend is how much can still be spent this billing cycle without
// eating into money already planned for budgets and bills.
type SafeToSpend struct {
	Amount         decimal.Decimal  `json:"amount"`          // IncomeReceived - Spent - SetAside
	IncomeReceived decimal.Decimal  `json:"income_received"` // Income recorded this cycle
	Spent          decimal.Decimal  `json:"spent"`           // All spending recorded this cycle
	SetAside       decimal.Decimal  `json:"set_aside"`       // What is left in budgets, including bills still due
	PerDay         decimal.Decimal  `json:"per_day"`         // Amount spread over the days left
	DaysLeft       int              `json:"days_left"`       // Days left in the cycle, including today
	CycleStart     time.Time        `json:"cycle_start"`
	NextCycleStart time.Time        `json:"next_cycle_start"`
	ExpectedIncome []ExpectedIncome `json:"expected_income"` // Recurring income not received yet; not counted
}

func sumCycleTransactions(accountID int64, transactionType string, start time.Time, end time.Time) (decimal.Decimal, error) {
	var total decimal.Decimal
	err := GetDb().NewSelect().
		Model((*types.Transaction)(nil)).
		ColumnExpr("COALESCE(SUM(t.amount), 0)").
		Where("t.account_id = ?", accountID).
		Where("t.type = ?", transactionType).
		Where("t.savings_allocation_id IS NULL").
		Where("t.deleted_date IS NULL").
		Where("t.date >= ?", start).
		Where("t.date <= ?", end).
		Scan(context.Background(), &total)
	return total, err
}

// budgetSetAside is the part of a budget still unspent in this billing cycle.
// Monthly budgets use what is left this month. Weekly budgets add a full week
// for every week that starts before the cycle ends. Yearly budgets count at
// most one month's share, so an annual budget does not swallow the month.
func budgetSetAside(budget types.Budget, timeNow time.Time, nextCycleStart time.Time) decimal.Decimal {
	if budget.StartDate.After(timeNow) || (budget.EndDate != nil && !budget.EndDate.After(timeNow)) {
		return decimal.Zero
	}
	remaining := budget.Amount
	if budget.Remaining != nil {
		remaining = *budget.Remaining
	}
	remaining = decimal.Max(remaining, decimal.Zero)

	switch budget.Period {
	case "weekly":
		if budget.PeriodEnd != nil && budget.PeriodEnd.Before(nextCycleStart) {
			weeks := int(math.Ceil(nextCycleStart.Sub(*budget.PeriodEnd).Hours() / 24 / 7))
			remaining = remaining.Add(budget.Amount.Mul(decimal.NewFromInt(int64(weeks))))
		}
	case "yearly":
		remaining = decimal.Min(remaining, monthlyBudgetAmount(budget))
	}
	return remaining
}

func GetSafeToSpend(accountID int64) (*SafeToSpend, error) {
	billingCycleDay, loc := GetAccountBillingSettings(accountID)
	timeNow := time.Now().In(loc)
	cycleStart, cycleEnd := CycleBounds(billingCycleDay, timeNow)
	nextCycleStart := ShiftCycle(cycleStart, billingCycleDay, 1)

	income, err := sumCycleTransactions(accountID, "income", cycleStart, cycleEnd)
	if err != nil {
		return nil, err
	}
	spent, err := sumCycleTransactions(accountID, "expense", cycleStart, cycleEnd)
	if err != nil {
		return nil, err
	}

	budgets, _, err := QueryBudgets(accountID, nil)
	if err != nil {
		return nil, err
	}
	setAside := decimal.Zero
	for _, budget := range budgets {
		setAside = setAside.Add(budgetSetAside(budget, timeNow, nextCycleStart))
	}

	today := time.Date(timeNow.Year(), timeNow.Month(), timeNow.Day(), 0, 0, 0, 0, loc)
	daysLeft := int(math.Ceil(nextCycleStart.Sub(today).Hours() / 24))
	if daysLeft < 1 {
		daysLeft = 1
	}

	amount := income.Sub(spent).Sub(setAside)
	result := &SafeToSpend{
		Amount:         amount,
		IncomeReceived: income,
		Spent:          spent,
		SetAside:       setAside,
		PerDay:         decimal.Max(amount, decimal.Zero).Div(decimal.NewFromInt(int64(daysLeft))).Round(2),
		DaysLeft:       daysLeft,
		CycleStart:     cycleStart,
		NextCycleStart: nextCycleStart,
		ExpectedIncome: []ExpectedIncome{},
	}

	items, _, err := QueryRecurringTransactions(RecurringTransactionFilters{AccountID: accountID, ActiveOnly: true})
	if err != nil {
		return nil, err
	}
	for _, item := range items {
		if item.Type == "income" && !item.TriggeredThisPeriod && item.NextPayDate != nil {
			result.ExpectedIncome = append(result.ExpectedIncome, ExpectedIncome{Description: item.Description, Amount: item.Amount, PayDate: *item.NextPayDate})
		}
	}

	return result, nil
}
