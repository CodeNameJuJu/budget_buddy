package db

import (
	"context"
	"time"

	"github.com/uptrace/bun"
)

// PushSubscription is a device that asked for phone notifications
type PushSubscription struct {
	bun.BaseModel `bun:"table:push_subscriptions,alias:ps"`

	ID           int64      `bun:"id,pk,autoincrement"`
	UserID       int64      `bun:"user_id,notnull"`
	AccountID    int64      `bun:"account_id,notnull"`
	Endpoint     string     `bun:"endpoint,notnull"`
	P256dh       string     `bun:"p256dh,notnull"`
	Auth         string     `bun:"auth,notnull"`
	UserAgent    *string    `bun:"user_agent"`
	CreatedDate  time.Time  `bun:"created_date,default:current_timestamp"`
	ModifiedDate *time.Time `bun:"modified_date"`
	DeletedDate  *time.Time `bun:"deleted_date"`
}

// SavePushSubscription stores a device, updating it if the browser
// subscribes again (the endpoint is unique per device)
func SavePushSubscription(subscription PushSubscription) error {
	timeNow := time.Now()
	subscription.ModifiedDate = &timeNow
	_, err := GetDb().NewInsert().Model(&subscription).
		Column("user_id", "account_id", "endpoint", "p256dh", "auth", "user_agent", "modified_date").
		On("CONFLICT (endpoint) DO UPDATE").
		Set("user_id = EXCLUDED.user_id").
		Set("account_id = EXCLUDED.account_id").
		Set("p256dh = EXCLUDED.p256dh").
		Set("auth = EXCLUDED.auth").
		Set("user_agent = EXCLUDED.user_agent").
		Set("modified_date = EXCLUDED.modified_date").
		Set("deleted_date = NULL").
		Exec(context.Background())
	return err
}

// RemovePushSubscription stops notifications to a device. The user ID is
// checked so one user cannot switch off someone else's device.
func RemovePushSubscription(endpoint string, userID int64) error {
	_, err := GetDb().NewDelete().
		Model((*PushSubscription)(nil)).
		Where("endpoint = ?", endpoint).
		Where("user_id = ?", userID).
		Exec(context.Background())
	return err
}

// RemoveExpiredPushSubscription forgets a device the push service says no
// longer exists
func RemoveExpiredPushSubscription(endpoint string) error {
	_, err := GetDb().NewDelete().Model((*PushSubscription)(nil)).Where("endpoint = ?", endpoint).Exec(context.Background())
	return err
}

// PushSubscriptionsForAccount lists every device of everyone on the account
func PushSubscriptionsForAccount(accountID int64) ([]PushSubscription, error) {
	var subscriptions []PushSubscription
	err := GetDb().NewSelect().Model(&subscriptions).
		Where("ps.account_id = ?", accountID).
		Where("ps.deleted_date IS NULL").
		Scan(context.Background())
	return subscriptions, err
}
