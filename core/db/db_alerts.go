package db

import (
	"context"
	"fmt"
	"log"
	"strings"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/shopspring/decimal"
	"github.com/uptrace/bun"
)

// ====================================================================================================
// region Settings
// ====================================================================================================

// AlertSettingDefaults are used for settings an account has not changed. The
// threshold is a percentage for budgets and days ahead for bills.
var AlertSettingDefaults = []types.AlertPreference{
	{Type: types.AlertSettingBudgets, Enabled: true, Threshold: intPointer(80)},
	{Type: types.AlertSettingBills, Enabled: true, Threshold: intPointer(3)},
	{Type: types.AlertSettingPayday, Enabled: true},
	{Type: types.AlertSettingMonthReview, Enabled: true},
}

func intPointer(value int) *int { return &value }

// GetAlertSettings returns every alert setting for the account, filling in
// defaults for any the account has not saved
func GetAlertSettings(accountID int64) ([]types.AlertPreference, error) {
	var saved []types.AlertPreference
	err := GetDb().NewSelect().Model(&saved).
		Where("ap.account_id = ?", accountID).
		Where("ap.deleted_date IS NULL").
		Scan(context.Background())
	if err != nil {
		return nil, err
	}

	settings := make([]types.AlertPreference, 0, len(AlertSettingDefaults))
	for _, setting := range AlertSettingDefaults {
		for _, choice := range saved {
			if choice.Type == setting.Type {
				setting.Enabled = choice.Enabled
				if choice.Threshold != nil {
					setting.Threshold = choice.Threshold
				}
			}
		}
		settings = append(settings, setting)
	}
	return settings, nil
}

// SaveAlertSetting stores one setting with an upsert. Every column is written
// explicitly, so switching a setting off (false) is saved too.
func SaveAlertSetting(accountID int64, setting types.AlertPreference) error {
	timeNow := time.Now()
	setting.AccountID = accountID
	setting.CreatedDate = timeNow
	setting.ModifiedDate = &timeNow
	setting.DeletedDate = nil

	_, err := GetDb().NewInsert().Model(&setting).
		Column("account_id", "type", "enabled", "threshold", "created_date", "modified_date", "deleted_date").
		On("CONFLICT (account_id, type) DO UPDATE").
		Set("enabled = EXCLUDED.enabled").
		Set("threshold = EXCLUDED.threshold").
		Set("modified_date = EXCLUDED.modified_date").
		Set("deleted_date = NULL").
		Exec(context.Background())
	return err
}

func findSetting(settings []types.AlertPreference, settingType types.AlertSetting) types.AlertPreference {
	for _, setting := range settings {
		if setting.Type == settingType {
			return setting
		}
	}
	return types.AlertPreference{Type: settingType}
}

// endregion

// ====================================================================================================
// region Reading and updating alerts
// ====================================================================================================

// GetAlerts lists the account's alerts, newest first, leaving out dismissed
// and expired ones
func GetAlerts(accountID int64, unreadOnly bool, limit int) ([]types.Alert, error) {
	var alerts []types.Alert
	query := GetDb().NewSelect().Model(&alerts).
		Where("al.account_id = ?", accountID).
		Where("al.deleted_date IS NULL").
		Where("al.expires_at IS NULL OR al.expires_at > ?", time.Now()).
		Order("al.created_date DESC", "al.id DESC")
	if unreadOnly {
		query = query.Where("al.is_read = FALSE")
	}
	if limit > 0 {
		query = query.Limit(limit)
	}
	err := query.Scan(context.Background())
	return alerts, err
}

func CountUnreadAlerts(accountID int64) (int, error) {
	return GetDb().NewSelect().
		Model((*types.Alert)(nil)).
		Where("al.account_id = ?", accountID).
		Where("al.deleted_date IS NULL").
		Where("al.is_read = FALSE").
		Where("al.expires_at IS NULL OR al.expires_at > ?", time.Now()).
		Count(context.Background())
}

func MarkAlertAsRead(alertID int64, accountID int64) error {
	_, err := GetDb().NewUpdate().
		Model((*types.Alert)(nil)).
		Set("is_read = TRUE").
		Set("modified_date = ?", time.Now()).
		Where("id = ?", alertID).
		Where("account_id = ?", accountID).
		Exec(context.Background())
	return err
}

func MarkAllAlertsAsRead(accountID int64) error {
	_, err := GetDb().NewUpdate().
		Model((*types.Alert)(nil)).
		Set("is_read = TRUE").
		Set("modified_date = ?", time.Now()).
		Where("account_id = ?", accountID).
		Where("is_read = FALSE").
		Where("deleted_date IS NULL").
		Exec(context.Background())
	return err
}

// DismissAlert removes an alert from the list. It stays in the table, so the
// same event is not alerted again.
func DismissAlert(alertID int64, accountID int64) error {
	_, err := GetDb().NewUpdate().
		Model((*types.Alert)(nil)).
		Set("deleted_date = ?", time.Now()).
		Set("is_read = TRUE").
		Where("id = ?", alertID).
		Where("account_id = ?", accountID).
		Where("deleted_date IS NULL").
		Exec(context.Background())
	return err
}

// ClearAlerts dismisses every alert on the account. Like DismissAlert, the
// rows stay so the same events are not alerted again.
func ClearAlerts(accountID int64) error {
	_, err := GetDb().NewUpdate().
		Model((*types.Alert)(nil)).
		Set("deleted_date = ?", time.Now()).
		Set("is_read = TRUE").
		Where("account_id = ?", accountID).
		Where("deleted_date IS NULL").
		Exec(context.Background())
	return err
}

// endregion

// ====================================================================================================
// region Generating alerts
// ====================================================================================================

// createAlertOnce saves an alert unless one with the same dedupe key already
// exists for the account, so generating repeatedly never duplicates alerts
func createAlertOnce(alert types.Alert) error {
	result, err := GetDb().NewInsert().Model(&alert).
		On("CONFLICT (account_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING").
		Exec(context.Background())
	if err != nil {
		return err
	}
	// Only a genuinely new alert is sent to phones
	if created, _ := result.RowsAffected(); created == 1 && OnAlertCreated != nil {
		go OnAlertCreated(alert)
	}
	return nil
}

// OnAlertCreated is called (in the background) for each new alert. The push
// package sets it to send phone notifications; it is a hook because the db
// package cannot import the packages that use it.
var OnAlertCreated func(alert types.Alert)

// resolveAlerts marks unread alerts as read once what they warned about has
// been dealt with (for example a bill that has now been captured)
func resolveAlerts(accountID int64, dedupeKeys ...string) error {
	_, err := GetDb().NewUpdate().
		Model((*types.Alert)(nil)).
		Set("is_read = TRUE").
		Set("modified_date = ?", time.Now()).
		Where("account_id = ?", accountID).
		Where("dedupe_key IN (?)", bun.In(dedupeKeys)).
		Where("is_read = FALSE").
		Exec(context.Background())
	return err
}

func stringPointer(value string) *string { return &value }

func dayKey(date time.Time) string { return date.Format("2006-01-02") }

// FormatRand formats an amount the way the app shows money: R 1 234,56
func FormatRand(amount decimal.Decimal) string {
	sign := ""
	if amount.IsNegative() {
		sign = "-"
		amount = amount.Abs()
	}
	whole, cents, _ := strings.Cut(amount.StringFixed(2), ".")
	var groups []string
	for len(whole) > 3 {
		groups = append([]string{whole[len(whole)-3:]}, groups...)
		whole = whole[:len(whole)-3]
	}
	groups = append([]string{whole}, groups...)
	return fmt.Sprintf("%sR %s,%s", sign, strings.Join(groups, " "), cents)
}

func formatDay(date time.Time) string { return date.Format("2 Jan") }

// alertContext is what every generator needs about the account's current cycle
type alertContext struct {
	accountID       int64
	settings        []types.AlertPreference
	billingCycleDay int
	location        *time.Location
	timeNow         time.Time
	today           time.Time
	cycleStart      time.Time
	nextCycleStart  time.Time
}

// GenerateAlerts raises any alerts that are due for the account. It is safe to
// run as often as needed: each event has a dedupe key and alerts only once.
func GenerateAlerts(accountID int64) error {
	settings, err := GetAlertSettings(accountID)
	if err != nil {
		return err
	}
	billingCycleDay, loc := GetAccountBillingSettings(accountID)
	timeNow := time.Now().In(loc)
	cycleStart, _ := CycleBounds(billingCycleDay, timeNow)
	ac := alertContext{
		accountID:       accountID,
		settings:        settings,
		billingCycleDay: billingCycleDay,
		location:        loc,
		timeNow:         timeNow,
		today:           time.Date(timeNow.Year(), timeNow.Month(), timeNow.Day(), 0, 0, 0, 0, loc),
		cycleStart:      cycleStart,
		nextCycleStart:  ShiftCycle(cycleStart, billingCycleDay, 1),
	}

	generators := []struct {
		setting types.AlertSetting
		run     func(alertContext) error
	}{
		{types.AlertSettingBudgets, generateBudgetAlerts},
		{types.AlertSettingBills, generateBillAlerts},
		{types.AlertSettingPayday, generatePaydayAlerts},
		{types.AlertSettingMonthReview, generateMonthReviewAlert},
	}
	for _, generator := range generators {
		if !findSetting(settings, generator.setting).Enabled {
			continue
		}
		if err := generator.run(ac); err != nil {
			return fmt.Errorf("%s alerts: %w", generator.setting, err)
		}
	}
	return nil
}

// GenerateAlertsForAllAccounts runs GenerateAlerts for every set-up account.
// It is called on a timer, so failures are logged and the next account is
// still processed.
func GenerateAlertsForAllAccounts() {
	var accountIDs []int64
	err := GetDb().NewSelect().
		Model((*types.Account)(nil)).
		Column("id").
		Where("deleted_date IS NULL").
		Where("onboarding_completed_at IS NOT NULL").
		Scan(context.Background(), &accountIDs)
	if err != nil {
		log.Printf("Alerts: could not list accounts: %v", err)
		return
	}
	for _, accountID := range accountIDs {
		if err := GenerateAlerts(accountID); err != nil {
			log.Printf("Alerts: account %d failed: %v", accountID, err)
		}
	}
}

// generateBudgetAlerts warns when a budget passes the chosen percentage this
// period, and again when it is overspent
func generateBudgetAlerts(ac alertContext) error {
	threshold := 80
	if setting := findSetting(ac.settings, types.AlertSettingBudgets); setting.Threshold != nil {
		threshold = *setting.Threshold
	}

	budgets, _, err := QueryBudgets(ac.accountID, nil)
	if err != nil {
		return err
	}
	for _, budget := range budgets {
		if budget.Spent == nil || !budget.Amount.IsPositive() || budget.PeriodStart == nil || budget.PeriodStart.After(ac.timeNow) {
			continue
		}
		spent := *budget.Spent
		budgetID := budget.ID
		period := dayKey(*budget.PeriodStart)
		percentage := spent.Div(budget.Amount).Mul(decimal.NewFromInt(100)).IntPart()

		var alert types.Alert
		switch {
		case spent.GreaterThan(budget.Amount):
			alert = types.Alert{
				Type:      types.AlertBudgetOver,
				Title:     fmt.Sprintf("%s is over budget", budget.Name),
				Message:   fmt.Sprintf("You've spent %s of %s, %s more than planned.", FormatRand(spent), FormatRand(budget.Amount), FormatRand(spent.Sub(budget.Amount))),
				Severity:  types.SeverityCritical,
				DedupeKey: stringPointer(fmt.Sprintf("budget_over:%d:%s", budget.ID, period)),
			}
		case percentage >= int64(threshold):
			alert = types.Alert{
				Type:      types.AlertBudgetLow,
				Title:     fmt.Sprintf("%s is running low", budget.Name),
				Message:   fmt.Sprintf("You've used %d%% (%s of %s). %s left.", percentage, FormatRand(spent), FormatRand(budget.Amount), FormatRand(budget.Amount.Sub(spent))),
				Severity:  types.SeverityWarning,
				DedupeKey: stringPointer(fmt.Sprintf("budget_low:%d:%s", budget.ID, period)),
			}
		default:
			continue
		}
		alert.AccountID = ac.accountID
		alert.ReferenceID = &budgetID
		alert.Link = stringPointer("/budgets")
		if err := createAlertOnce(alert); err != nil {
			return err
		}
	}
	return nil
}

// generateBillAlerts reminds about bills due soon and flags bills whose due
// day has passed without being captured. Capturing a bill clears its alerts.
func generateBillAlerts(ac alertContext) error {
	daysAhead := 3
	if setting := findSetting(ac.settings, types.AlertSettingBills); setting.Threshold != nil {
		daysAhead = *setting.Threshold
	}

	items, _, err := QueryRecurringTransactions(RecurringTransactionFilters{AccountID: ac.accountID, ActiveOnly: true})
	if err != nil {
		return err
	}
	cycle := dayKey(ac.cycleStart)
	for _, item := range items {
		if item.Type != "expense" || item.DueDay == nil {
			continue
		}
		dueKey := fmt.Sprintf("bill_due:%d:%s", item.ID, cycle)
		missedKey := fmt.Sprintf("bill_missed:%d:%s", item.ID, cycle)
		if item.TriggeredThisPeriod {
			if err := resolveAlerts(ac.accountID, dueKey, missedKey); err != nil {
				return err
			}
			continue
		}

		dueDate := IncomePayDate(ac.cycleStart, ac.billingCycleDay, *item.DueDay)
		daysUntilDue := int(dueDate.Sub(ac.today).Hours() / 24)
		itemID := item.ID
		alert := types.Alert{AccountID: ac.accountID, ReferenceID: &itemID, Link: stringPointer("/budgets?tab=bills")}

		switch {
		case daysUntilDue >= 0 && daysUntilDue <= daysAhead:
			when := "on " + formatDay(dueDate)
			if daysUntilDue == 0 {
				when = "today"
			} else if daysUntilDue == 1 {
				when = "tomorrow"
			}
			expiresAt := dueDate.AddDate(0, 0, 1)
			alert.Type = types.AlertBillDue
			alert.Title = fmt.Sprintf("%s is due %s", item.Description, when)
			alert.Message = fmt.Sprintf("%s is due %s. Capture it once it has gone off.", FormatRand(item.Amount), when)
			alert.Severity = types.SeverityInfo
			alert.DedupeKey = &dueKey
			alert.ExpiresAt = &expiresAt
		case daysUntilDue < 0 && !item.CreatedDate.In(ac.location).After(dueDate):
			alert.Type = types.AlertBillMissed
			alert.Title = fmt.Sprintf("%s hasn't been captured", item.Description)
			alert.Message = fmt.Sprintf("It was due on %s (%s). Capture it, or check that it was paid.", formatDay(dueDate), FormatRand(item.Amount))
			alert.Severity = types.SeverityWarning
			alert.DedupeKey = &missedKey
		default:
			continue
		}
		if err := createAlertOnce(alert); err != nil {
			return err
		}
	}
	return nil
}

// generatePaydayAlerts tells the user their recurring income was recorded,
// with what is safe to spend this month. Only recent pay days alert, so
// turning alerts on does not announce an old salary.
func generatePaydayAlerts(ac alertContext) error {
	items, _, err := QueryRecurringTransactions(RecurringTransactionFilters{AccountID: ac.accountID, ActiveOnly: true})
	if err != nil {
		return err
	}
	var safeToSpend *SafeToSpend
	for _, item := range items {
		if item.Type != "income" || item.TriggeredTransaction == nil {
			continue
		}
		paidOn := item.TriggeredTransaction.Date
		if ac.today.Sub(time.Date(paidOn.Year(), paidOn.Month(), paidOn.Day(), 0, 0, 0, 0, ac.location)) > 3*24*time.Hour {
			continue
		}
		if safeToSpend == nil {
			if safeToSpend, err = GetSafeToSpend(ac.accountID); err != nil {
				return err
			}
		}
		itemID := item.ID
		alert := types.Alert{
			AccountID:   ac.accountID,
			Type:        types.AlertPayday,
			Title:       fmt.Sprintf("%s has been recorded", item.Description),
			Message:     fmt.Sprintf("%s came in. Safe to spend until payday: %s.", FormatRand(item.Amount), FormatRand(safeToSpend.Amount)),
			Severity:    types.SeverityInfo,
			ReferenceID: &itemID,
			DedupeKey:   stringPointer(fmt.Sprintf("payday:%d:%s", item.ID, dayKey(ac.cycleStart))),
			Link:        stringPointer("/"),
		}
		if err := createAlertOnce(alert); err != nil {
			return err
		}
	}
	return nil
}

// generateMonthReviewAlert summarises the cycle that just ended, in the first
// days of the new one
func generateMonthReviewAlert(ac alertContext) error {
	if ac.today.Sub(ac.cycleStart) > 5*24*time.Hour {
		return nil
	}
	previousStart := ShiftCycle(ac.cycleStart, ac.billingCycleDay, -1)
	previousEnd := ac.cycleStart.Add(-time.Nanosecond)

	income, err := sumCycleTransactions(ac.accountID, "income", previousStart, previousEnd)
	if err != nil {
		return err
	}
	spent, err := sumCycleTransactions(ac.accountID, "expense", previousStart, previousEnd)
	if err != nil {
		return err
	}
	if income.IsZero() && spent.IsZero() {
		return nil
	}

	budgets, _, err := QueryBudgets(ac.accountID, nil)
	if err != nil {
		return err
	}
	var overspent []string
	for i := range budgets {
		budget := &budgets[i]
		if budget.Period != "monthly" || !budget.Amount.IsPositive() || budget.StartDate.After(previousEnd) {
			continue
		}
		budgetSpent, err := calculateBudgetSpent(budget, previousStart, &ac.cycleStart)
		if err != nil {
			return err
		}
		if budgetSpent.GreaterThan(budget.Amount) {
			overspent = append(overspent, fmt.Sprintf("%s by %s", budget.Name, FormatRand(budgetSpent.Sub(budget.Amount))))
		}
	}

	net := income.Sub(spent)
	summary := fmt.Sprintf("In %s, out %s, so you saved %s.", FormatRand(income), FormatRand(spent), FormatRand(net))
	if net.IsNegative() {
		summary = fmt.Sprintf("In %s, out %s, so you spent %s more than came in.", FormatRand(income), FormatRand(spent), FormatRand(net.Abs()))
	}
	budgetsLine := " Every budget stayed on track."
	severity := types.SeverityInfo
	if len(overspent) > 0 {
		budgetsLine = " Over budget: " + strings.Join(overspent, ", ") + "."
		severity = types.SeverityWarning
	}

	return createAlertOnce(types.Alert{
		AccountID: ac.accountID,
		Type:      types.AlertMonthReview,
		Title:     fmt.Sprintf("Your month in review (%s to %s)", formatDay(previousStart), formatDay(previousEnd)),
		Message:   summary + budgetsLine,
		Severity:  severity,
		DedupeKey: stringPointer("month_review:" + dayKey(previousStart)),
		Link:      stringPointer("/insights?tab=history"),
	})
}

// endregion
