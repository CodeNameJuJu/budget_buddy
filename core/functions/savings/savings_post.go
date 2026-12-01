package savings

import (
	"fmt"
	"net/http"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/shopspring/decimal"
)

type POSTPotRequest struct {
	Name               string  `json:"name"`
	Icon               *string `json:"icon,omitempty"`
	Colour             *string `json:"colour,omitempty"`
	Target             *string `json:"target,omitempty"`
	Contribution       *string `json:"contribution,omitempty"`
	ContributionPeriod *string `json:"contribution_period,omitempty"`
	TargetDate         *string `json:"target_date,omitempty"` // YYYY-MM-DD
}

func (p *POSTPotRequest) Validate() error {
	if p.Name == "" {
		return fmt.Errorf("name is required")
	}
	if p.Target != nil {
		if _, err := decimal.NewFromString(*p.Target); err != nil {
			return fmt.Errorf("target must be a valid number")
		}
	}
	if p.Contribution != nil {
		if _, err := decimal.NewFromString(*p.Contribution); err != nil {
			return fmt.Errorf("contribution must be a valid number")
		}
	}
	if p.ContributionPeriod != nil {
		switch *p.ContributionPeriod {
		case "weekly", "fortnightly", "monthly":
		default:
			return fmt.Errorf("contribution_period must be weekly, fortnightly, or monthly")
		}
	}
	return nil
}

func POSTPot(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req POSTPotRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if err := req.Validate(); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, err.Error())
		return
	}

	pot := types.SavingsPot{
		AccountID: accountID,
		Name:      req.Name,
		Icon:      req.Icon,
		Colour:    req.Colour,
	}

	if req.Target != nil {
		t, _ := decimal.NewFromString(*req.Target)
		pot.Target = &t
	}
	if req.Contribution != nil {
		c, _ := decimal.NewFromString(*req.Contribution)
		pot.Contribution = &c
	}
	if req.ContributionPeriod != nil {
		pot.ContributionPeriod = req.ContributionPeriod
	}
	if req.TargetDate != nil {
		targetDate, err := optionalDate(*req.TargetDate, "target_date")
		if err != nil {
			helpers.RespondError(w, http.StatusBadRequest, err.Error())
			return
		}
		pot.TargetDate = targetDate
	}

	if err := db.InsertSavingsPot(&pot); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not create savings pot")
		return
	}

	helpers.RespondData(w, pot, 1)
}

type POSTAllocationRequest struct {
	SavingsPotID int64   `json:"savings_pot_id"`
	Amount       string  `json:"amount"`
	Notes        *string `json:"notes,omitempty"`
}

func (p *POSTAllocationRequest) Validate() error {
	if p.SavingsPotID == 0 {
		return fmt.Errorf("savings_pot_id is required")
	}
	if p.Amount == "" {
		return fmt.Errorf("amount is required")
	}
	amount, err := decimal.NewFromString(p.Amount)
	if err != nil {
		return fmt.Errorf("amount must be a valid number")
	}
	if amount.IsZero() {
		return fmt.Errorf("amount cannot be zero")
	}
	return nil
}

func POSTAllocation(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req POSTAllocationRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if err := req.Validate(); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, err.Error())
		return
	}

	if owned, err := db.SavingsPotBelongsToAccount(req.SavingsPotID, accountID); err != nil || !owned {
		helpers.RespondError(w, http.StatusBadRequest, "Savings pot not found")
		return
	}

	amount, _ := decimal.NewFromString(req.Amount)

	allocation := types.SavingsAllocation{
		AccountID:    accountID,
		SavingsPotID: req.SavingsPotID,
		Amount:       amount,
		Notes:        req.Notes,
	}

	// Create automatic transaction for the savings operation
	accountType := "savings"
	transactionType := "income" // Default to income (deposit to savings)
	transactionAmount := amount.Abs()
	description := "Savings deposit"

	// If amount is negative, it's a withdrawal
	if amount.IsNegative() {
		transactionType = "expense" // Withdrawal from savings is an expense
		description = "Savings withdrawal"
	}

	transaction := types.Transaction{
		AccountID:       accountID,
		Amount:          transactionAmount,
		Type:            transactionType,
		Description:     &description,
		Date:            time.Now(),
		AccountType:     &accountType,
		CreatedByUserID: createdByUser(r),
	}

	if err := db.InsertSavingsAllocationWithTransaction(&allocation, &transaction); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not create savings allocation")
		return
	}

	helpers.RespondData(w, allocation, 1)
}

// createdByUser is the signed-in user, recorded as who added the transaction
func createdByUser(r *http.Request) *int64 {
	userID, ok := auth.GetUserIDFromContext(r)
	if !ok {
		return nil
	}
	id := int64(userID)
	return &id
}
