// SPDX-License-Identifier: GPL-3.0-only

package postgres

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

var _ driver.CatalogLoader = (*PostgresDriver)(nil)

func TestPgRelkindCategory(t *testing.T) {
	cases := map[string]string{
		"r": constant.CatalogTables, "p": constant.CatalogTables,
		"f": constant.CatalogForeignTables, "v": constant.CatalogViews, "m": constant.CatalogMaterializedViews,
		"S": constant.CatalogSequences, "i": constant.CatalogIndexes, "I": constant.CatalogIndexes,
	}
	for relkind, want := range cases {
		if got, ok := pgRelkindCategory(relkind); !ok || got != want {
			t.Errorf("%s: got %q ok=%v, want %q", relkind, got, ok, want)
		}
	}
	for _, relkind := range []string{"t", "c", "x"} {
		if _, ok := pgRelkindCategory(relkind); ok {
			t.Errorf("relkind %q must not map to a category", relkind)
		}
	}
}

func TestPgProcCategoryAndSelectable(t *testing.T) {
	for prokind, want := range map[string]string{
		"f": constant.CatalogFunctions, "p": constant.CatalogProcedures, "a": constant.CatalogAggregateFunctions,
	} {
		if got, ok := pgProcCategory(prokind); !ok || got != want {
			t.Errorf("%s: got %q ok=%v, want %q", prokind, got, ok, want)
		}
	}
	if _, ok := pgProcCategory("w"); ok {
		t.Error("window functions must not map to a category")
	}
	for relkind, want := range map[string]bool{"r": true, "p": true, "v": true, "m": true, "f": true, "S": false, "i": false} {
		if got := pgSelectable(relkind); got != want {
			t.Errorf("pgSelectable(%q) = %v, want %v", relkind, got, want)
		}
	}
}

func TestPostgresCatalogGroupsCoverEachCategoryOnce(t *testing.T) {
	got := driver.SupportedCategories(New(), false)
	want := []string{
		constant.CatalogTables, constant.CatalogForeignTables, constant.CatalogViews,
		constant.CatalogMaterializedViews, constant.CatalogSequences, constant.CatalogIndexes,
		constant.CatalogFunctions, constant.CatalogProcedures, constant.CatalogAggregateFunctions,
		constant.CatalogDataTypes,
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("categories = %v, want %v", got, want)
	}
}

// TestCatalogGroupsMatchLegacyFetchSchema checks, on a real Postgres server,
// that the grouped loader returns the same tree as the per-schema loop it
// replaced. The legacy queries went through information_schema, which hides
// objects the user holds no privilege on; the grouped loader lists them and
// flags them NoAccess, so tables/views/foreign tables/matviews may gain
// flagged extras. Opt in with ZENTRO_TEST_PG_DSN (a postgres:// URL).
func TestCatalogGroupsMatchLegacyFetchSchema(t *testing.T) {
	dsn := os.Getenv("ZENTRO_TEST_PG_DSN")
	if dsn == "" {
		t.Skip("set ZENTRO_TEST_PG_DSN to compare against a real Postgres server")
	}
	db, err := sql.Open("pgx", dsn)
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
		drivertest.AssertTreeParity(t, legacy, grouped,
			constant.CatalogTables, constant.CatalogForeignTables, constant.CatalogViews, constant.CatalogMaterializedViews)
	}
}
