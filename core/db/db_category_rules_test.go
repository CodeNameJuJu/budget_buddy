package db

import (
	"testing"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
)

func TestMatchCategoryRule(t *testing.T) {
	groceries := &types.Category{ID: 1, Type: "expense"}
	fuel := &types.Category{ID: 2, Type: "expense"}
	salary := &types.Category{ID: 3, Type: "income"}
	rules := []types.CategoryRule{
		{Pattern: "checkers", CategoryID: 1, Category: groceries},
		{Pattern: "checkers fuel", CategoryID: 2, Category: fuel},
		{Pattern: "acme payroll", CategoryID: 3, Category: salary},
	}

	tests := []struct {
		name            string
		description     string
		transactionType string
		want            *int64
	}{
		{"matches ignoring case", "CHECKERS Sandton", "expense", int64Pointer(1)},
		{"longest pattern wins", "Checkers Fuel Rivonia", "expense", int64Pointer(2)},
		{"type must match", "ACME payroll November", "expense", nil},
		{"income rule", "ACME Payroll November", "income", int64Pointer(3)},
		{"no match", "Woolworths", "expense", nil},
		{"empty description", "", "expense", nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := MatchCategoryRule(rules, tt.description, tt.transactionType)
			if (got == nil) != (tt.want == nil) || (got != nil && *got != *tt.want) {
				t.Errorf("got %v, want %v", got, tt.want)
			}
		})
	}
}

func int64Pointer(value int64) *int64 { return &value }
