package onboarding

import (
	"strings"
	"testing"
)

func strPtr(s string) *string { return &s }

func TestToSetupDefaultsAndValidates(t *testing.T) {
	req := POSTOnboardingRequest{
		Categories: []POSTOnboardingCategory{
			{Name: " Rent ", Type: "expense"},
			{Name: "Groceries", Type: "expense", Limit: strPtr("4000")},
			{Name: "Salary", Type: "income"},
		},
		Bills: []POSTOnboardingBill{{Description: "Flat rent", Amount: "8500", Category: "Rent"}},
	}
	setup, err := req.toSetup()
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if setup.BillingCycleDay != 25 {
		t.Errorf("billing day = %d, want the default 25", setup.BillingCycleDay)
	}
	if setup.Categories[0].Name != "Rent" {
		t.Errorf("category name not trimmed: %q", setup.Categories[0].Name)
	}
	if setup.Categories[1].Limit == nil || setup.Categories[1].Limit.String() != "4000" {
		t.Errorf("limit not parsed: %v", setup.Categories[1].Limit)
	}
	if len(setup.Bills) != 1 || setup.Bills[0].CategoryName != "Rent" {
		t.Errorf("bill not linked to its category: %+v", setup.Bills)
	}
}

func TestToSetupRejectsBadInput(t *testing.T) {
	tests := []struct {
		name    string
		req     POSTOnboardingRequest
		wantErr string
	}{
		{"billing day too high", POSTOnboardingRequest{BillingCycleDay: 32}, "billing_cycle_day"},
		{"duplicate category", POSTOnboardingRequest{Categories: []POSTOnboardingCategory{{Name: "Rent", Type: "expense"}, {Name: "rent", Type: "expense"}}}, "listed twice"},
		{"bad type", POSTOnboardingRequest{Categories: []POSTOnboardingCategory{{Name: "Rent", Type: "other"}}}, "income or expense"},
		{"zero limit", POSTOnboardingRequest{Categories: []POSTOnboardingCategory{{Name: "Food", Type: "expense", Limit: strPtr("0")}}}, "greater than zero"},
		{"bill without category", POSTOnboardingRequest{Bills: []POSTOnboardingBill{{Description: "Rent", Amount: "100", Category: "Rent"}}}, "chosen expense categories"},
		{"bill on income category", POSTOnboardingRequest{
			Categories: []POSTOnboardingCategory{{Name: "Salary", Type: "income"}},
			Bills:      []POSTOnboardingBill{{Description: "Pay", Amount: "100", Category: "Salary"}},
		}, "chosen expense categories"},
		{"negative bill", POSTOnboardingRequest{
			Categories: []POSTOnboardingCategory{{Name: "Rent", Type: "expense"}},
			Bills:      []POSTOnboardingBill{{Description: "Rent", Amount: "-5", Category: "Rent"}},
		}, "greater than zero"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := tt.req.toSetup()
			if err == nil || !strings.Contains(err.Error(), tt.wantErr) {
				t.Errorf("error = %v, want one containing %q", err, tt.wantErr)
			}
		})
	}
}
