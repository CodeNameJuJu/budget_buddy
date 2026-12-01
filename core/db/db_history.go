package db

import (
	"context"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/shopspring/decimal"
)

type BudgetHistory struct {
	BudgetID int64           `json:"budget_id"`
	Name     string          `json:"name"`
	Planned  decimal.Decimal `json:"planned"` // The budget's current amount, as a monthly figure
	Spent    decimal.Decimal `json:"spent"`
}

type BillPayment struct {
	RecurringID int64           `json:"recurring_id"`
	Description string          `json:"description"`
	Amount      decimal.Decimal `json:"amount"` // Total captured for the bill in the cycle
}

// CycleHistory is one billing cycle (pay month) looking back
type CycleHistory struct {
	CycleStart time.Time       `json:"cycle_start"`
	CycleEnd   time.Time       `json:"cycle_end"` // Last day of the cycle
	Income     decimal.Decimal `json:"income"`
	Spent      decimal.Decimal `json:"spent"`
	Budgets    []BudgetHistory `json:"budgets"`
	Bills      []BillPayment   `json:"bills"`
}

// GetMonthlyHistory returns the last few billing cycles, newest first, with
// income, spending, how each budget did and what each bill cost. Budgets have
// no stored history, so planned amounts use each budget's current amount.
func GetMonthlyHistory(accountID int64, months int) ([]CycleHistory, error) {
	billingCycleDay, loc := GetAccountBillingSettings(accountID)
	currentStart, _ := CycleBounds(billingCycleDay, time.Now().In(loc))

	budgets, _, err := QueryBudgets(accountID, nil)
	if err != nil {
		return nil, err
	}

	history := make([]CycleHistory, 0, months)
	for i := 0; i < months; i++ {
		start := ShiftCycle(currentStart, billingCycleDay, -i)
		next := ShiftCycle(currentStart, billingCycleDay, -i+1)
		end := next.Add(-time.Nanosecond)

		income, err := sumCycleTransactions(accountID, "income", start, end)
		if err != nil {
			return nil, err
		}
		spent, err := sumCycleTransactions(accountID, "expense", start, end)
		if err != nil {
			return nil, err
		}

		cycle := CycleHistory{CycleStart: start, CycleEnd: next.AddDate(0, 0, -1), Income: income, Spent: spent, Budgets: []BudgetHistory{}, Bills: []BillPayment{}}
		for j := range budgets {
			budget := &budgets[j]
			if budget.StartDate.After(end) || (budget.EndDate != nil && !budget.EndDate.After(start)) {
				continue
			}
			budgetSpent, err := calculateBudgetSpent(budget, start, &next)
			if err != nil {
				return nil, err
			}
			cycle.Budgets = append(cycle.Budgets, BudgetHistory{BudgetID: budget.ID, Name: budget.Name, Planned: monthlyBudgetAmount(*budget), Spent: budgetSpent})
		}

		if cycle.Bills, err = billPaymentsInCycle(accountID, start, end); err != nil {
			return nil, err
		}
		history = append(history, cycle)
	}
	return history, nil
}

func billPaymentsInCycle(accountID int64, start time.Time, end time.Time) ([]BillPayment, error) {
	var payments []BillPayment
	err := GetDb().NewSelect().
		Model((*types.Transaction)(nil)).
		ColumnExpr("rt.id AS recurring_id, rt.description AS description, COALESCE(SUM(t.amount), 0) AS amount").
		Join("JOIN recurring_transactions AS rt ON rt.id = t.recurring_transaction_id").
		Where("t.account_id = ?", accountID).
		Where("t.type = ?", "expense").
		Where("t.deleted_date IS NULL").
		Where("t.date >= ?", start).
		Where("t.date <= ?", end).
		GroupExpr("rt.id, rt.description").
		OrderExpr("rt.description ASC").
		Scan(context.Background(), &payments)
	if payments == nil {
		payments = []BillPayment{}
	}
	return payments, err
}
