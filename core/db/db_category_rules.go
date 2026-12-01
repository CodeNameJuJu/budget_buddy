package db

import (
	"context"
	"sort"
	"strings"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
)

func QueryCategoryRules(accountID int64) ([]types.CategoryRule, error) {
	var rules []types.CategoryRule
	err := GetDb().NewSelect().Model(&rules).
		Relation("Category").
		Where("cr.account_id = ?", accountID).
		Where("cr.deleted_date IS NULL").
		Order("cr.pattern ASC").
		Scan(context.Background())
	return rules, err
}

func InsertCategoryRule(rule *types.CategoryRule) error {
	_, err := GetDb().NewInsert().Model(rule).Returning("*").Exec(context.Background())
	return err
}

func SoftDeleteCategoryRule(ruleID int64, accountID int64) error {
	_, err := GetDb().NewUpdate().
		Model((*types.CategoryRule)(nil)).
		Set("deleted_date = ?", time.Now()).
		Where("id = ?", ruleID).
		Where("account_id = ?", accountID).
		Where("deleted_date IS NULL").
		Exec(context.Background())
	return err
}

// MatchCategoryRule returns the category for a description, or nil. Matching
// ignores case; when several rules match, the longest (most specific) pattern
// wins, and a rule only applies to transactions of its category's type.
func MatchCategoryRule(rules []types.CategoryRule, description string, transactionType string) *int64 {
	text := strings.ToLower(description)
	if text == "" {
		return nil
	}
	sorted := append([]types.CategoryRule(nil), rules...)
	sort.SliceStable(sorted, func(i, j int) bool { return len(sorted[i].Pattern) > len(sorted[j].Pattern) })
	for _, rule := range sorted {
		if rule.Category == nil || rule.Category.Type != transactionType || rule.Category.DeletedDate != nil {
			continue
		}
		if pattern := strings.ToLower(strings.TrimSpace(rule.Pattern)); pattern != "" && strings.Contains(text, pattern) {
			categoryID := rule.CategoryID
			return &categoryID
		}
	}
	return nil
}

// CategoryForDescription applies the account's rules to one description
func CategoryForDescription(accountID int64, description string, transactionType string) (*int64, error) {
	rules, err := QueryCategoryRules(accountID)
	if err != nil || len(rules) == 0 {
		return nil, err
	}
	return MatchCategoryRule(rules, description, transactionType), nil
}

// ApplyCategoryRules files every uncategorised transaction that matches a rule
// and returns how many were categorised. Savings and credit records are left
// alone, since they have their own pages.
func ApplyCategoryRules(accountID int64) (int, error) {
	rules, err := QueryCategoryRules(accountID)
	if err != nil || len(rules) == 0 {
		return 0, err
	}

	var transactions []types.Transaction
	err = GetDb().NewSelect().Model(&transactions).
		Column("t.id", "t.description", "t.type").
		Where("t.account_id = ?", accountID).
		Where("t.deleted_date IS NULL").
		Where("t.category_id IS NULL").
		Where("t.description IS NOT NULL").
		Where("t.savings_allocation_id IS NULL").
		Where("t.credit_payment_id IS NULL").
		Scan(context.Background())
	if err != nil {
		return 0, err
	}

	categorised := 0
	for _, transaction := range transactions {
		categoryID := MatchCategoryRule(rules, *transaction.Description, transaction.Type)
		if categoryID == nil {
			continue
		}
		_, err := GetDb().NewUpdate().
			Model((*types.Transaction)(nil)).
			Set("category_id = ?", *categoryID).
			Set("modified_date = ?", time.Now()).
			Where("id = ?", transaction.ID).
			Where("account_id = ?", accountID).
			Where("category_id IS NULL").
			Exec(context.Background())
		if err != nil {
			return categorised, err
		}
		categorised++
	}
	return categorised, nil
}
