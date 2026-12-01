package auth

import (
	"archive/zip"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/CodeNameJuJu/budget_buddy/core/db"
	"github.com/CodeNameJuJu/budget_buddy/core/helpers"
)

const exportReadme = `Your Bêre Bietjie data

data.json holds everything in one file. Each CSV holds one kind of data and
opens in Excel or Google Sheets. Rows marked with a deleted_date were removed
in the app but are still stored until your account is deleted.

Passwords, login tokens and notification keys are not included.
`

// ExportData downloads everything stored about the signed-in user and their
// account as a ZIP of CSV files plus one JSON file (the POPIA right of access)
func (h *AuthHandler) ExportData(w http.ResponseWriter, r *http.Request) {
	userID, ok := GetUserIDFromContext(r)
	accountID, hasAccount := GetAccountIDFromContext(r)
	if !ok || !hasAccount {
		helpers.RespondError(w, http.StatusUnauthorized, "User not authenticated")
		return
	}

	sections, err := db.ExportUserData(int64(userID), accountID)
	if err != nil {
		log.Printf("Data export failed for user %d: %v", userID, err)
		helpers.RespondError(w, http.StatusInternalServerError, "Could not prepare your data")
		return
	}

	filename := fmt.Sprintf("bere-bietjie-data-%s.zip", time.Now().Format("2006-01-02"))
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))

	archive := zip.NewWriter(w)
	if err := writeExport(archive, sections); err != nil {
		// Headers are sent, so the download is cut short and the error logged
		log.Printf("Data export failed while writing for user %d: %v", userID, err)
	}
	if err := archive.Close(); err != nil {
		log.Printf("Data export could not finish for user %d: %v", userID, err)
	}
}

func writeExport(archive *zip.Writer, sections []db.ExportSection) error {
	readme, err := archive.Create("README.txt")
	if err != nil {
		return err
	}
	if _, err := readme.Write([]byte(exportReadme)); err != nil {
		return err
	}

	jsonFile, err := archive.Create("data.json")
	if err != nil {
		return err
	}
	all := map[string]interface{}{"exported_at": time.Now().Format(time.RFC3339)}
	for _, section := range sections {
		all[section.Name] = section.Rows
	}
	encoder := json.NewEncoder(jsonFile)
	encoder.SetIndent("", "  ")
	if err := encoder.Encode(all); err != nil {
		return err
	}

	for _, section := range sections {
		file, err := archive.Create(section.Name + ".csv")
		if err != nil {
			return err
		}
		writer := csv.NewWriter(file)
		if err := writer.Write(section.Columns); err != nil {
			return err
		}
		for _, row := range section.Rows {
			record := make([]string, len(section.Columns))
			for i, column := range section.Columns {
				if value := row[column]; value != nil {
					record[i] = fmt.Sprint(value)
				}
			}
			if err := writer.Write(record); err != nil {
				return err
			}
		}
		writer.Flush()
		if err := writer.Error(); err != nil {
			return err
		}
	}
	return nil
}
