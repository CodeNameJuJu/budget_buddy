-- Budgets with active recurring expenses are calculated from them instead of
-- a manually entered amount. Bring existing budgets in line once; the API
-- keeps them in sync from here on.
UPDATE budgets b
SET amount        = totals.total,
    modified_date = CURRENT_TIMESTAMP
FROM (
    SELECT budget_id, SUM(amount) AS total
    FROM recurring_transactions
    WHERE type = 'expense'
      AND is_active = TRUE
      AND deleted_date IS NULL
    GROUP BY budget_id
) totals
WHERE b.id = totals.budget_id
  AND b.deleted_date IS NULL
  AND b.amount <> totals.total;
