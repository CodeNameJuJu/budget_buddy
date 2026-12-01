-- Accounts are sent through the setup wizard until onboarding is completed or
-- skipped. Accounts that already hold data have clearly been set up, so they
-- are marked as onboarded and never see the wizard.
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMP;

UPDATE accounts a
SET onboarding_completed_at = COALESCE(a.created_date, CURRENT_TIMESTAMP)
WHERE a.onboarding_completed_at IS NULL
  AND (
    EXISTS (SELECT 1 FROM categories c WHERE c.account_id = a.id AND c.deleted_date IS NULL)
    OR EXISTS (SELECT 1 FROM budgets b WHERE b.account_id = a.id AND b.deleted_date IS NULL)
    OR EXISTS (SELECT 1 FROM transactions t WHERE t.account_id = a.id AND t.deleted_date IS NULL)
  );
