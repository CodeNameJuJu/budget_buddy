package types

import (
	"time"

	"github.com/shopspring/decimal"
	"github.com/uptrace/bun"
)

// Account represents a user account in the system.
type Account struct {
	bun.BaseModel `bun:"table:accounts,alias:a"`

	ID              int64            `json:"id" bun:"id,pk,autoincrement"`
	UserID          int64            `json:"user_id" bun:"user_id,notnull"`
	UserIDs         []int64          `json:"user_ids,omitempty" bun:"user_ids,array"`
	Name            string           `json:"name" bun:"name,notnull"`
	Email           string           `json:"email" bun:"email,notnull,unique"`
	Currency        string           `json:"currency" bun:"currency,notnull,default:'ZAR'"`
	Timezone        *string          `json:"timezone,omitempty" bun:"timezone"`
	BillingCycleDay *int             `json:"billing_cycle_day,omitempty" bun:"billing_cycle_day,default:25"`
	SavingsBalance  *decimal.Decimal `json:"savings_balance,omitempty" bun:"savings_balance,type:numeric(12,2)"`
	// Set once the setup wizard is completed or skipped
	OnboardingCompletedAt *time.Time `json:"onboarding_completed_at" bun:"onboarding_completed_at"`

	Timestamps
}
