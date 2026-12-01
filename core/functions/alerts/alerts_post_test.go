package alerts

import (
	"testing"

	"github.com/CodeNameJuJu/budget_buddy/utils/types"
)

func intPtr(value int) *int { return &value }

func TestValidateThreshold(t *testing.T) {
	tests := []struct {
		name      string
		setting   types.AlertSetting
		threshold *int
		wantError bool
	}{
		{"budget default", types.AlertSettingBudgets, nil, false},
		{"budget 80%", types.AlertSettingBudgets, intPtr(80), false},
		{"budget too low", types.AlertSettingBudgets, intPtr(10), true},
		{"budget over 100%", types.AlertSettingBudgets, intPtr(120), true},
		{"bills on the day", types.AlertSettingBills, intPtr(0), false},
		{"bills too far ahead", types.AlertSettingBills, intPtr(30), true},
		{"payday has no threshold", types.AlertSettingPayday, intPtr(5), true},
		{"payday switched", types.AlertSettingPayday, nil, false},
		{"unknown setting", types.AlertSetting("goals"), nil, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := validateThreshold(tt.setting, tt.threshold); (err != nil) != tt.wantError {
				t.Errorf("error = %v, want error %v", err, tt.wantError)
			}
		})
	}
}
