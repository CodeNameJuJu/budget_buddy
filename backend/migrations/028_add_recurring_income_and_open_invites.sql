-- Recurring income (such as a salary) is not spent from a budget, so a
-- recurring item only needs a budget when it is an expense (enforced by the
-- API). The earner records whose income it is on a shared account.
ALTER TABLE recurring_transactions ALTER COLUMN budget_id DROP NOT NULL;
ALTER TABLE recurring_transactions ADD COLUMN IF NOT EXISTS earner_user_id BIGINT;

-- Recurring income is recorded automatically on its pay day; this index keeps
-- the hourly job cheap
CREATE INDEX IF NOT EXISTS idx_recurring_transactions_active_income
    ON recurring_transactions(account_id)
    WHERE type = 'income' AND is_active = TRUE AND deleted_date IS NULL;

-- Partners can be invited before they have registered; the invite is linked
-- to their user when they accept it
ALTER TABLE account_merge_tokens ALTER COLUMN to_user_id DROP NOT NULL;

-- Income used to be added to a budget and took the budget's (expense)
-- category. Income never counts towards a budget, so detach existing income
-- from budgets and from expense categories.
UPDATE recurring_transactions
SET budget_id = NULL, modified_date = CURRENT_TIMESTAMP
WHERE type = 'income' AND budget_id IS NOT NULL;

UPDATE recurring_transactions rt
SET category_id = NULL, modified_date = CURRENT_TIMESTAMP
FROM categories c
WHERE rt.category_id = c.id
  AND rt.type = 'income'
  AND c.type <> 'income';
