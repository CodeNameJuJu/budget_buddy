package db

import (
	"testing"

	"github.com/shopspring/decimal"
)

func TestFormatRand(t *testing.T) {
	tests := map[string]string{
		"0":       "R 0,00",
		"199":     "R 199,00",
		"1234.5":  "R 1 234,50",
		"25000":   "R 25 000,00",
		"1234567": "R 1 234 567,00",
		"-300.25": "-R 300,25",
		"999.999": "R 1 000,00",
	}
	for input, want := range tests {
		if got := FormatRand(decimal.RequireFromString(input)); got != want {
			t.Errorf("FormatRand(%s) = %q, want %q", input, got, want)
		}
	}
}
