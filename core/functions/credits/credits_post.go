package credits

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

type POSTCreditPotRequest struct {
	Name           string  `json:"name"`
	Icon           *string `json:"icon,omitempty"`
	Colour         *string `json:"colour,omitempty"`
	TotalPayable   string  `json:"total_payable"`
	MonthlyPayment *string `json:"monthly_payment,omitempty"`
	PaymentPeriod  *string `json:"payment_period,omitempty"`
	InterestRate   *string `json:"interest_rate,omitempty"`
	InterestPeriod *string `json:"interest_period,omitempty"`
}

func (p *POSTCreditPotRequest) Validate() error {
	if p.Name == "" {
		return fmt.Errorf("name is required")
	}
	if p.TotalPayable == "" {
		return fmt.Errorf("total_payable is required")
	}
	if totalPayable, err := decimal.NewFromString(p.TotalPayable); err != nil || totalPayable.Sign() <= 0 {
		return fmt.Errorf("total_payable must be a number greater than zero")
	}
	if p.MonthlyPayment != nil {
		if _, err := decimal.NewFromString(*p.MonthlyPayment); err != nil {
			return fmt.Errorf("monthly_payment must be a valid number")
		}
	}
	if p.PaymentPeriod != nil {
		switch *p.PaymentPeriod {
		case "weekly", "fortnightly", "monthly":
		default:
			return fmt.Errorf("payment_period must be weekly, fortnightly, or monthly")
		}
	}
	if p.InterestRate != nil {
		if _, err := decimal.NewFromString(*p.InterestRate); err != nil {
			return fmt.Errorf("interest_rate must be a valid number")
		}
	}
	if p.InterestPeriod != nil {
		switch *p.InterestPeriod {
		case "monthly", "annually":
		default:
			return fmt.Errorf("interest_period must be monthly or annually")
		}
	}
	return nil
}

func POSTCreditPot(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req POSTCreditPotRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if err := req.Validate(); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, err.Error())
		return
	}

	totalPayable, _ := decimal.NewFromString(req.TotalPayable)

	pot := types.CreditPot{
		AccountID:    accountID,
		Name:         req.Name,
		Icon:         req.Icon,
		Colour:       req.Colour,
		TotalPayable: totalPayable,
	}

	if req.MonthlyPayment != nil {
		mp, _ := decimal.NewFromString(*req.MonthlyPayment)
		pot.MonthlyPayment = &mp
	}
	if req.PaymentPeriod != nil {
		pot.PaymentPeriod = req.PaymentPeriod
	}
	if req.InterestRate != nil {
		ir, _ := decimal.NewFromString(*req.InterestRate)
		pot.InterestRate = &ir
	}
	if req.InterestPeriod != nil {
		pot.InterestPeriod = req.InterestPeriod
	}

	if err := db.InsertCreditPot(&pot); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not create credit pot")
		return
	}

	helpers.RespondData(w, pot, 1)
}

type POSTCreditPaymentRequest struct {
	CreditPotID int64   `json:"credit_pot_id"`
	Amount      string  `json:"amount"`
	Notes       *string `json:"notes,omitempty"`
}

func (p *POSTCreditPaymentRequest) Validate() error {
	if p.CreditPotID == 0 {
		return fmt.Errorf("credit_pot_id is required")
	}
	if p.Amount == "" {
		return fmt.Errorf("amount is required")
	}
	if amount, err := decimal.NewFromString(p.Amount); err != nil || amount.Sign() <= 0 {
		return fmt.Errorf("amount must be a number greater than zero")
	}
	return nil
}

func POSTCreditPayment(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req POSTCreditPaymentRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if err := req.Validate(); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, err.Error())
		return
	}

	if owned, err := db.CreditPotBelongsToAccount(req.CreditPotID, accountID); err != nil || !owned {
		helpers.RespondError(w, http.StatusBadRequest, "Credit pot not found")
		return
	}

	amount, _ := decimal.NewFromString(req.Amount)

	payment := types.CreditPayment{
		AccountID:   accountID,
		CreditPotID: req.CreditPotID,
		Amount:      amount,
		Notes:       req.Notes,
	}

	// Record the payment as a credit transaction
	accountType := "credit"
	description := "Credit payment"
	transaction := types.Transaction{
		AccountID:       accountID,
		Amount:          amount,
		Type:            "expense",
		Description:     &description,
		Date:            time.Now(),
		AccountType:     &accountType,
		CreatedByUserID: createdByUser(r),
	}

	if err := db.InsertCreditPaymentWithTransaction(&payment, &transaction); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not create credit payment")
		return
	}

	helpers.RespondData(w, payment, 1)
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
