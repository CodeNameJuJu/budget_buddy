package db

import (
	"testing"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/shopspring/decimal"
)

func date(year int, month time.Month, day int) time.Time {
	return time.Date(year, month, day, 0, 0, 0, 0, time.UTC)
}

func TestCycleBounds(t *testing.T) {
	tests := []struct {
		name      string
		day       int
		moment    time.Time
		wantStart time.Time
		wantNext  time.Time
	}{
		{"mid cycle", 25, date(2026, time.March, 28), date(2026, time.March, 25), date(2026, time.April, 25)},
		{"before billing day", 25, date(2026, time.March, 10), date(2026, time.February, 25), date(2026, time.March, 25)},
		{"on billing day", 25, date(2026, time.March, 25), date(2026, time.March, 25), date(2026, time.April, 25)},
		{"day 31 in February", 31, date(2026, time.February, 28), date(2026, time.February, 28), date(2026, time.March, 31)},
		{"day 31 before short month end", 31, date(2026, time.March, 2), date(2026, time.February, 28), date(2026, time.March, 31)},
		{"day 30 into April", 30, date(2026, time.April, 30), date(2026, time.April, 30), date(2026, time.May, 30)},
		{"day 29 in leap year", 29, date(2028, time.February, 29), date(2028, time.February, 29), date(2028, time.March, 29)},
		{"year boundary", 25, date(2027, time.January, 3), date(2026, time.December, 25), date(2027, time.January, 25)},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			start, end := CycleBounds(tt.day, tt.moment)
			if !start.Equal(tt.wantStart) {
				t.Errorf("start = %s, want %s", start, tt.wantStart)
			}
			if want := tt.wantNext.Add(-time.Nanosecond); !end.Equal(want) {
				t.Errorf("end = %s, want %s", end, want)
			}
		})
	}
}

func TestShiftCycleDoesNotDrift(t *testing.T) {
	start := date(2026, time.January, 31)
	want := []time.Time{
		date(2026, time.February, 28),
		date(2026, time.March, 31),
		date(2026, time.April, 30),
	}
	for i, w := range want {
		if got := ShiftCycle(start, 31, i+1); !got.Equal(w) {
			t.Errorf("shift %d = %s, want %s", i+1, got, w)
		}
	}
	if got := ShiftCycle(start, 31, -2); !got.Equal(date(2025, time.November, 30)) {
		t.Errorf("shift -2 = %s, want 2025-11-30", got)
	}
}

func TestMonthlyBudgetAmount(t *testing.T) {
	tests := []struct {
		period string
		amount int64
		want   string
	}{
		{"monthly", 1200, "1200"},
		{"weekly", 120, "520"},
		{"yearly", 1200, "100"},
	}
	for _, tt := range tests {
		got := monthlyBudgetAmount(types.Budget{Period: tt.period, Amount: decimal.NewFromInt(tt.amount)})
		if !got.Equal(decimal.RequireFromString(tt.want)) {
			t.Errorf("%s: got %s, want %s", tt.period, got, tt.want)
		}
	}
}
