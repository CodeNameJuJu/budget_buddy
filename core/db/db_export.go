package db

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/uptrace/bun"
)

// exportHiddenColumns are never included in a data export: they are secrets,
// not personal information about the user (password hashes, login tokens and
// device encryption keys)
var exportHiddenColumns = map[string]bool{
	"password_hash": true,
	"p256dh":        true,
	"auth":          true,
}

func isHiddenColumn(column string) bool {
	return exportHiddenColumns[column] || strings.Contains(column, "token") || strings.Contains(column, "secret")
}

// ExportSection is one kind of data, as rows of column -> value
type ExportSection struct {
	Name    string                   `json:"name"`
	Columns []string                 `json:"columns"`
	Rows    []map[string]interface{} `json:"rows"`
}

// exportRows reads a table's rows for the user or account, leaving out hidden
// columns and turning values into plain JSON-friendly types
func exportRows(ctx context.Context, query string, args ...interface{}) ([]string, []map[string]interface{}, error) {
	rows, err := GetDb().QueryContext(ctx, query, args...)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()

	allColumns, err := rows.Columns()
	if err != nil {
		return nil, nil, err
	}
	var columns []string
	for _, column := range allColumns {
		if !isHiddenColumn(column) {
			columns = append(columns, column)
		}
	}

	var result []map[string]interface{}
	for rows.Next() {
		values := make([]interface{}, len(allColumns))
		pointers := make([]interface{}, len(allColumns))
		for i := range values {
			pointers[i] = &values[i]
		}
		if err := rows.Scan(pointers...); err != nil {
			return nil, nil, err
		}
		row := map[string]interface{}{}
		for i, column := range allColumns {
			if isHiddenColumn(column) {
				continue
			}
			switch value := values[i].(type) {
			case []byte:
				row[column] = string(value)
			case time.Time:
				row[column] = value.Format(time.RFC3339)
			default:
				row[column] = value
			}
		}
		result = append(result, row)
	}
	return columns, result, rows.Err()
}

// ExportUserData collects everything stored about a user and their account,
// for the "Download my data" right of access. Every table with the user's or
// the account's ID is included, so new tables are exported automatically.
func ExportUserData(userID int64, accountID int64) ([]ExportSection, error) {
	ctx := context.Background()
	var sections []ExportSection

	add := func(name string, query string, args ...interface{}) error {
		columns, rows, err := exportRows(ctx, query, args...)
		if err != nil {
			return fmt.Errorf("exporting %s: %w", name, err)
		}
		if rows == nil {
			rows = []map[string]interface{}{}
		}
		sections = append(sections, ExportSection{Name: name, Columns: columns, Rows: rows})
		return nil
	}

	if err := add("profile", "SELECT * FROM users WHERE id = ?", userID); err != nil {
		return nil, err
	}
	if err := add("account", "SELECT * FROM accounts WHERE id = ?", accountID); err != nil {
		return nil, err
	}

	tablesFor := func(column string) ([]string, error) {
		var tables []string
		err := GetDb().NewRaw(`
			SELECT c.table_name FROM information_schema.columns c
			JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
			WHERE c.table_schema = current_schema() AND c.column_name = ? AND t.table_type = 'BASE TABLE'
		`, column).Scan(ctx, &tables)
		sort.Strings(tables)
		return tables, err
	}

	accountTables, err := tablesFor("account_id")
	if err != nil {
		return nil, err
	}
	exported := map[string]bool{"users": true, "accounts": true}
	for _, table := range accountTables {
		if exported[table] {
			continue
		}
		exported[table] = true
		if err := add(table, "SELECT * FROM ? WHERE account_id = ? ORDER BY 1", bun.Ident(table), accountID); err != nil {
			return nil, err
		}
	}

	userTables, err := tablesFor("user_id")
	if err != nil {
		return nil, err
	}
	for _, table := range userTables {
		if exported[table] {
			continue
		}
		exported[table] = true
		if err := add(table, "SELECT * FROM ? WHERE user_id = ? ORDER BY 1", bun.Ident(table), userID); err != nil {
			return nil, err
		}
	}

	return sections, nil
}
