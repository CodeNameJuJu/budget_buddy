package types

import "github.com/uptrace/bun"

// CategoryRule files transactions whose description contains Pattern under a
// category, for example "checkers" -> Groceries
type CategoryRule struct {
	bun.BaseModel `bun:"table:category_rules,alias:cr"`

	ID         int64  `json:"id" bun:"id,pk,autoincrement"`
	AccountID  int64  `json:"account_id" bun:"account_id,notnull"`
	Pattern    string `json:"pattern" bun:"pattern,notnull"`
	CategoryID int64  `json:"category_id" bun:"category_id,notnull"`

	Category *Category `json:"category,omitempty" bun:"rel:belongs-to,join:category_id=id"`

	Timestamps
}
