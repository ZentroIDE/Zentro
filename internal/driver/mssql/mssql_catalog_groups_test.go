// SPDX-License-Identifier: GPL-3.0-only

package mssql

import (
	"context"
	"database/sql"
	"io"
	"log/slog"
	"os"
	"reflect"
	"testing"
	"time"

	"zentro/internal/constant"
	"zentro/internal/driver"
	"zentro/internal/driver/drivertest"
)

var _ driver.CatalogLoader = (*MSSQLDriver)(nil)

func TestMSSQLObjectCategory(t *testing.T) {
	cases := map[string]string{
		"U": constant.CatalogTables, "V": constant.CatalogViews,
		"FN": constant.CatalogFunctions, "IF": constant.CatalogFunctions, "TF": constant.CatalogFunctions,
		"FS": constant.CatalogFunctions, "FT": constant.CatalogFunctions,
		"P": constant.CatalogProcedures, "PC": constant.CatalogProcedures, "X": constant.CatalogProcedures,
	}
	for objectType, want := range cases {
		if got, ok := mssqlObjectCategory(objectType); !ok || got != want {
			t.Errorf("%s: got %q ok=%v, want %q", objectType, got, ok, want)
		}
	}
	// sys.objects.type is char(2): single-letter types arrive space-padded.
	for padded, want := range map[string]string{"U ": constant.CatalogTables, "V ": constant.CatalogViews, "P ": constant.CatalogProcedures} {
		if got, ok := mssqlObjectCategory(padded); !ok || got != want {
			t.Errorf("%q: got %q ok=%v, want %q", padded, got, ok, want)
		}
	}
	if _, ok := mssqlObjectCategory("S"); ok {
		t.Error("system table type S must not map to a category")
	}
}

func TestMSSQLCatalogGroupsCoverEachCategoryOnce(t *testing.T) {
	got := driver.SupportedCategories(New(), false)
	want := []string{
		constant.CatalogTables, constant.CatalogViews, constant.CatalogFunctions, constant.CatalogProcedures,
		constant.CatalogIndexes, constant.CatalogDataTypes,
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("categories = %v, want %v", got, want)
	}
}

// TestCatalogGroupsMatchLegacyFetchSchema checks, on a real SQL Server, that
// the grouped loader returns the same tree as the per-schema loop it replaced.
// Opt in with ZENTRO_TEST_MSSQL_DSN (a sqlserver:// URL).
func TestCatalogGroupsMatchLegacyFetchSchema(t *testing.T) {
	dsn := os.Getenv("ZENTRO_TEST_MSSQL_DSN")
	if dsn == "" {
		t.Skip("set ZENTRO_TEST_MSSQL_DSN to compare against a real SQL Server")
	}
	db, err := sql.Open("sqlserver", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	d := New()

	for _, showAll := range []bool{false, true} {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)

		start := time.Now()
		legacy, err := d.legacyFetchSchema(ctx, db, showAll, logger)
		legacyElapsed := time.Since(start)
		if err != nil {
			cancel()
			t.Fatalf("legacy (showAll=%v): %v", showAll, err)
		}
		start = time.Now()
		grouped, err := d.FetchSchema(ctx, db, showAll, logger)
		groupedElapsed := time.Since(start)
		cancel()
		if err != nil {
			t.Fatalf("grouped (showAll=%v): %v", showAll, err)
		}

		t.Logf("showAll=%v schemas=%d legacy=%s grouped=%s", showAll, len(grouped), legacyElapsed, groupedElapsed)
		drivertest.AssertTreeParity(t, legacy, grouped)
	}
}
