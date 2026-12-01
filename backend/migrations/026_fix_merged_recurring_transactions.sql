-- Account merges used to move budgets but not their recurring transactions,
-- leaving recurring items on the closed account. A recurring item always
-- belongs to the same account as its budget, so move any strays back.
UPDATE recurring_transactions rt
SET account_id    = b.account_id,
    modified_date = CURRENT_TIMESTAMP
FROM budgets b
WHERE rt.budget_id = b.id
  AND rt.account_id <> b.account_id;
