-- Alerts are created at most once per event: the dedupe key (for example
-- "budget_low:12:2026-11-25") is unique per account, so the hourly job and
-- opening the alerts list can both generate alerts without making duplicates.
-- Link is the page an alert opens.
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS dedupe_key VARCHAR(255);
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS link VARCHAR(255);

CREATE UNIQUE INDEX IF NOT EXISTS idx_alerts_account_dedupe_key
    ON alerts(account_id, dedupe_key)
    WHERE dedupe_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_alerts_account_unread
    ON alerts(account_id)
    WHERE is_read = FALSE AND deleted_date IS NULL;

-- Retire alerts from the previous alert system. They were only created by a
-- manual button, repeated after expiring, and include goal alerts for goals
-- that cannot be created any more.
UPDATE alerts
SET deleted_date = CURRENT_TIMESTAMP
WHERE deleted_date IS NULL
  AND type IN ('budget_threshold', 'budget_exceeded', 'goal_achieved', 'goal_milestone',
               'weekly_summary', 'monthly_summary', 'unusual_transaction', 'bill_reminder', 'bill_overdue');

UPDATE alert_preferences
SET deleted_date = CURRENT_TIMESTAMP
WHERE deleted_date IS NULL
  AND type NOT IN ('budgets', 'bills', 'payday', 'month_review');
