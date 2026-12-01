package types

import (
	"time"

	"github.com/uptrace/bun"
)

type AlertType string

// Alerts that can be raised. Each belongs to one AlertSetting.
const (
	AlertBudgetLow   AlertType = "budget_low"   // A budget passed the chosen percentage
	AlertBudgetOver  AlertType = "budget_over"  // A budget was overspent
	AlertBillDue     AlertType = "bill_due"     // A bill is due within the chosen number of days
	AlertBillMissed  AlertType = "bill_missed"  // A bill's due day passed and it was not captured
	AlertPayday      AlertType = "payday"       // Recurring income was recorded
	AlertMonthReview AlertType = "month_review" // Summary of the billing cycle that just ended
)

// AlertSetting is a group of alerts the user can switch on or off
type AlertSetting string

const (
	AlertSettingBudgets     AlertSetting = "budgets"      // Threshold: percentage of the budget used
	AlertSettingBills       AlertSetting = "bills"        // Threshold: days before the due day
	AlertSettingPayday      AlertSetting = "payday"       // No threshold
	AlertSettingMonthReview AlertSetting = "month_review" // No threshold
)

type AlertSeverity string

const (
	SeverityInfo     AlertSeverity = "info"
	SeverityWarning  AlertSeverity = "warning"
	SeverityCritical AlertSeverity = "critical"
)

// Alert is a notification shown in the bell
type Alert struct {
	bun.BaseModel `bun:"table:alerts,alias:al"`

	ID          int64         `json:"id" bun:"id,pk,autoincrement"`
	AccountID   int64         `json:"account_id" bun:"account_id,notnull"`
	Type        AlertType     `json:"type" bun:"type,notnull"`
	Title       string        `json:"title" bun:"title,notnull"`
	Message     string        `json:"message" bun:"message,notnull"`
	Severity    AlertSeverity `json:"severity" bun:"severity,notnull"`
	IsRead      bool          `json:"is_read" bun:"is_read,notnull,default:false"`
	ExpiresAt   *time.Time    `json:"expires_at,omitempty" bun:"expires_at"`
	ReferenceID *int64        `json:"reference_id,omitempty" bun:"reference_id"` // ID of the related budget or bill
	Metadata    *string       `json:"metadata,omitempty" bun:"metadata"`
	DedupeKey   *string       `json:"-" bun:"dedupe_key"`        // Unique per account, so each event alerts once
	Link        *string       `json:"link,omitempty" bun:"link"` // Page the alert opens

	Timestamps
}

// AlertPreference stores an account's choice for one AlertSetting. Settings
// without a row use their defaults.
type AlertPreference struct {
	bun.BaseModel `bun:"table:alert_preferences,alias:ap"`

	ID        int64        `json:"id,omitempty" bun:"id,pk,autoincrement"`
	AccountID int64        `json:"-" bun:"account_id,notnull"`
	Type      AlertSetting `json:"type" bun:"type,notnull"`
	Enabled   bool         `json:"enabled" bun:"enabled,notnull"`
	Threshold *int         `json:"threshold,omitempty" bun:"threshold"`

	Timestamps
}
