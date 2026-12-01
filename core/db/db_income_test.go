package db

import (
	"testing"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/shopspring/decimal"
)

func TestIncomePayDate(t *testing.T) {
	tests := []struct {
		name       string
		cycleStart time.Time
		billingDay int
		payDay     int
		want       time.Time
	}{
		{"paid on the billing day", date(2026, time.March, 25), 25, 25, date(2026, time.March, 25)},
		{"paid later in the same month", date(2026, time.March, 1), 1, 15, date(2026, time.March, 15)},
		{"paid early the next month", date(2026, time.March, 25), 25, 1, date(2026, time.April, 1)},
		{"pay day clamped in February", date(2026, time.February, 1), 1, 31, date(2026, time.February, 28)},
		{"billing day clamped in February", date(2026, time.February, 28), 31, 30, date(2026, time.February, 28)},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := IncomePayDate(tt.cycleStart, tt.billingDay, tt.payDay); !got.Equal(tt.want) {
				t.Errorf("got %s, want %s", got, tt.want)
			}
		})
	}
}

func TestBudgetSetAside(t *testing.T) {
	timeNow := date(2026, time.March, 10)
	nextCycleStart := date(2026, time.March, 25)
	money := func(value int64) *decimal.Decimal { d := decimal.NewFromInt(value); return &d }
	weekEnd := date(2026, time.March, 14)
	future := date(2026, time.April, 1)
	ended := date(2026, time.March, 1)

	tests := []struct {
		name   string
		budget types.Budget
		want   int64
	}{
		{"monthly uses what is left", types.Budget{Period: "monthly", Amount: decimal.NewFromInt(1000), Remaining: money(400), StartDate: date(2026, time.January, 1)}, 400},
		{"overspent sets nothing aside", types.Budget{Period: "monthly", Amount: decimal.NewFromInt(1000), Remaining: money(-50), StartDate: date(2026, time.January, 1)}, 0},
		{"weekly adds the weeks left", types.Budget{Period: "weekly", Amount: decimal.NewFromInt(100), Remaining: money(30), StartDate: date(2026, time.January, 1), PeriodEnd: &weekEnd}, 30 + 2*100},
		{"yearly is capped at a month", types.Budget{Period: "yearly", Amount: decimal.NewFromInt(12000), Remaining: money(9000), StartDate: date(2026, time.January, 1)}, 1000},
		{"not started yet", types.Budget{Period: "monthly", Amount: decimal.NewFromInt(500), StartDate: future}, 0},
		{"already ended", types.Budget{Period: "monthly", Amount: decimal.NewFromInt(500), StartDate: date(2026, time.January, 1), EndDate: &ended}, 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := budgetSetAside(tt.budget, timeNow, nextCycleStart); !got.Equal(decimal.NewFromInt(tt.want)) {
				t.Errorf("got %s, want %d", got, tt.want)
			}
		})
	}
}
