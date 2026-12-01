package onboarding

import (
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/shopspring/decimal"
)

const maxOnboardingItems = 50

type POSTOnboardingCategory struct {
	Name   string  `json:"name"`
	Type   string  `json:"type"`
	Icon   *string `json:"icon,omitempty"`
	Colour *string `json:"colour,omitempty"`
	Limit  *string `json:"limit,omitempty"` // Monthly spending limit for an expense category without bills
}

type POSTOnboardingBill struct {
	Description string `json:"description"`
	Amount      string `json:"amount"`
	DueDay      *int   `json:"due_day,omitempty"`
	Category    string `json:"category"` // Name of one of the submitted expense categories
}

// POSTOnboardingRequest is the result of the setup wizard. Sending empty
// lists skips setup and only records the billing day.
type POSTOnboardingIncome struct {
	Amount      string `json:"amount"`
	AlreadyPaid bool   `json:"already_paid"`
}

type POSTOnboardingRequest struct {
	BillingCycleDay int                      `json:"billing_cycle_day"`
	Categories      []POSTOnboardingCategory `json:"categories"`
	Bills           []POSTOnboardingBill     `json:"bills"`
	Income          *POSTOnboardingIncome    `json:"income,omitempty"` // Take-home pay, paid on the billing day
}

func (p *POSTOnboardingRequest) toSetup() (db.OnboardingSetup, error) {
	setup := db.OnboardingSetup{BillingCycleDay: p.BillingCycleDay}
	if p.BillingCycleDay == 0 {
		setup.BillingCycleDay = 25
	}
	if setup.BillingCycleDay < 1 || setup.BillingCycleDay > 31 {
		return setup, fmt.Errorf("billing_cycle_day must be between 1 and 31")
	}
	if len(p.Categories) > maxOnboardingItems || len(p.Bills) > maxOnboardingItems {
		return setup, fmt.Errorf("setup can include at most %d categories and %d bills", maxOnboardingItems, maxOnboardingItems)
	}

	expenseCategories := map[string]bool{}
	seen := map[string]bool{}
	for _, item := range p.Categories {
		name := strings.TrimSpace(item.Name)
		if name == "" {
			return setup, fmt.Errorf("every category needs a name")
		}
		if item.Type != "income" && item.Type != "expense" {
			return setup, fmt.Errorf("category %q must be income or expense", name)
		}
		if seen[strings.ToLower(name)] {
			return setup, fmt.Errorf("category %q is listed twice", name)
		}
		seen[strings.ToLower(name)] = true

		category := db.OnboardingCategory{Name: name, Type: item.Type, Icon: item.Icon, Colour: item.Colour}
		if item.Limit != nil && strings.TrimSpace(*item.Limit) != "" {
			limit, err := decimal.NewFromString(strings.TrimSpace(*item.Limit))
			if err != nil || !limit.IsPositive() {
				return setup, fmt.Errorf("the limit for %q must be a number greater than zero", name)
			}
			category.Limit = &limit
		}
		if item.Type == "expense" {
			expenseCategories[name] = true
		}
		setup.Categories = append(setup.Categories, category)
	}

	for _, bill := range p.Bills {
		description := strings.TrimSpace(bill.Description)
		if description == "" {
			return setup, fmt.Errorf("every bill needs a description")
		}
		amount, err := decimal.NewFromString(strings.TrimSpace(bill.Amount))
		if err != nil || !amount.IsPositive() {
			return setup, fmt.Errorf("the amount for %q must be a number greater than zero", description)
		}
		if bill.DueDay != nil && (*bill.DueDay < 1 || *bill.DueDay > 31) {
			return setup, fmt.Errorf("the due day for %q must be between 1 and 31", description)
		}
		category := strings.TrimSpace(bill.Category)
		if !expenseCategories[category] {
			return setup, fmt.Errorf("the bill %q must use one of the chosen expense categories", description)
		}
		setup.Bills = append(setup.Bills, db.OnboardingBill{Description: description, Amount: amount, DueDay: bill.DueDay, CategoryName: category})
	}

	if p.Income != nil && strings.TrimSpace(p.Income.Amount) != "" {
		amount, err := decimal.NewFromString(strings.TrimSpace(p.Income.Amount))
		if err != nil || !amount.IsPositive() {
			return setup, fmt.Errorf("take-home pay must be a number greater than zero")
		}
		setup.Income = &db.OnboardingIncome{Amount: amount, AlreadyPaid: p.Income.AlreadyPaid}
	}

	return setup, nil
}

func POSTOnboarding(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	userID, hasUser := auth.GetUserIDFromContext(r)
	if !ok || !hasUser {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req POSTOnboardingRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	setup, err := req.toSetup()
	if err != nil {
		helpers.RespondError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := db.CompleteOnboarding(accountID, int64(userID), setup); err != nil {
		if errors.Is(err, db.ErrOnboardingCompleted) {
			helpers.RespondError(w, http.StatusConflict, "Setup has already been completed for this account")
			return
		}
		helpers.RespondError(w, http.StatusInternalServerError, "Could not save your setup")
		return
	}

	helpers.RespondData(w, map[string]int{"categories": len(setup.Categories), "bills": len(setup.Bills)}, 1)
}
