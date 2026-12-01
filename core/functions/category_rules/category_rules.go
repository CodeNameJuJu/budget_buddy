package category_rules

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/functions/auth"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
	"github.com/CodeNameJuJu/budget_buddy/utils/types"
	"github.com/go-chi/chi/v5"
)

const maxPatternLength = 100

func GETCategoryRules(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}
	rules, err := db.QueryCategoryRules(accountID)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not load your rules")
		return
	}
	helpers.RespondData(w, rules, len(rules))
}

type POSTCategoryRuleRequest struct {
	Pattern    string `json:"pattern"`
	CategoryID int64  `json:"category_id"`
}

func POSTCategoryRule(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	var req POSTCategoryRuleRequest
	if err := helpers.DecodeBody(r, &req); err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	pattern := strings.TrimSpace(req.Pattern)
	if len(pattern) < 2 || len(pattern) > maxPatternLength {
		helpers.RespondError(w, http.StatusBadRequest, "The text to match must be 2 to 100 characters")
		return
	}
	if owned, err := db.CategoryBelongsToAccount(req.CategoryID, accountID); err != nil || !owned {
		helpers.RespondError(w, http.StatusBadRequest, "Category not found")
		return
	}

	rule := types.CategoryRule{AccountID: accountID, Pattern: pattern, CategoryID: req.CategoryID}
	if err := db.InsertCategoryRule(&rule); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not save the rule")
		return
	}
	helpers.RespondData(w, rule, 1)
}

func DELETECategoryRule(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}
	ruleID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		helpers.RespondError(w, http.StatusBadRequest, "Invalid rule ID")
		return
	}
	if err := db.SoftDeleteCategoryRule(ruleID, accountID); err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not delete the rule")
		return
	}
	helpers.RespondData(w, nil, 0)
}

// POSTApplyCategoryRules files existing uncategorised transactions using the rules
func POSTApplyCategoryRules(w http.ResponseWriter, r *http.Request) {
	accountID, ok := auth.GetAccountIDFromContext(r)
	if !ok {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}
	categorised, err := db.ApplyCategoryRules(accountID)
	if err != nil {
		helpers.RespondError(w, http.StatusInternalServerError, "Could not apply your rules")
		return
	}
	helpers.RespondData(w, map[string]int{"categorised": categorised}, 1)
}
