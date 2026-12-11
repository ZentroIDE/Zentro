// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"strings"
	"testing"
)

func TestQualifyMSSQLTables(t *testing.T) {
	inPayroll := func(names ...string) mssqlObjectLookup {
		set := map[string]bool{}
		for _, n := range names {
			set[strings.ToLower(n)] = true
		}
		return func(_ string, asked []string) (map[string]bool, error) {
			out := map[string]bool{}
			for _, n := range asked {
				if set[strings.ToLower(n)] {
					out[strings.ToLower(n)] = true
				}
			}
			return out, nil
		}
	}
	cases := []struct {
		name, in, want string
		exists         []string
	}{
		{"bare table", "SELECT * from LunchRates;", "SELECT * from [payroll].LunchRates;", []string{"LunchRates"}},
		{"case differs from catalog", "select * from lunchrates", "select * from [payroll].lunchrates", []string{"LunchRates"}},
		{"already qualified", "SELECT * from payroll.LunchRates", "SELECT * from payroll.LunchRates", []string{"LunchRates"}},
		{"other schema stays", "SELECT * from dbo.Employees", "SELECT * from dbo.Employees", []string{"Employees"}},
		{"not in picked schema", "SELECT * from Employees", "SELECT * from Employees", nil},
		{"bracketed", "SELECT * FROM [LunchRates] a JOIN [Pay Rates] b ON 1=1", "SELECT * FROM [payroll].[LunchRates] a JOIN [payroll].[Pay Rates] b ON 1=1", []string{"LunchRates", "Pay Rates"}},
		{"temp table untouched", "SELECT * FROM #LunchRates", "SELECT * FROM #LunchRates", []string{"LunchRates"}},
		{"cte wins", "WITH LunchRates AS (SELECT 1 x) SELECT * FROM LunchRates", "WITH LunchRates AS (SELECT 1 x) SELECT * FROM LunchRates", []string{"LunchRates"}},
		{"function call skipped", "SELECT * FROM LunchRates(1)", "SELECT * FROM LunchRates(1)", []string{"LunchRates"}},
		{"insert into with columns", "INSERT INTO LunchRates (a) VALUES (1)", "INSERT INTO [payroll].LunchRates (a) VALUES (1)", []string{"LunchRates"}},
		{"update and delete", "UPDATE LunchRates SET a=1; DELETE FROM LunchRates", "UPDATE [payroll].LunchRates SET a=1; DELETE FROM [payroll].LunchRates", []string{"LunchRates"}},
		{"string and comment untouched", "SELECT 'from LunchRates' -- from LunchRates\n", "SELECT 'from LunchRates' -- from LunchRates\n", []string{"LunchRates"}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := qualifyMSSQLTables(c.in, "payroll", inPayroll(c.exists...)); got != c.want {
				t.Errorf("got  %q\nwant %q", got, c.want)
			}
		})
	}
}
