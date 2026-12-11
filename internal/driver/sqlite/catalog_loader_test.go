// SPDX-License-Identifier: GPL-3.0-only

package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"io"
	"log/slog"
	"reflect"
	"testing"

	"zentro/internal/constant"
	"zentro/internal/driver"
	"zentro/internal/driver/drivertest"
)

func TestSQLiteThroughTheWholeTreeAdapterMatchesFetchSchema(t *testing.T) {
	db := testSQLiteDB(t)
	for _, stmt := range []string{
		`CREATE TABLE orders (id INTEGER PRIMARY KEY)`,
		`CREATE TABLE users (id INTEGER PRIMARY KEY)`,
		`CREATE VIEW user_ids AS SELECT id FROM users`,
	} {
		if _, err := db.Exec(stmt); err != nil {
			t.Fatal(err)
		}
	}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	d := New()

	want, err := d.FetchSchema(context.Background(), db, false, logger)
	if err != nil {
		t.Fatal(err)
	}
	loader := driver.AsCatalogLoader(d, logger)
	got, err := driver.FetchSchemaViaGroups(context.Background(), db, loader, false, logger)
	if err != nil {
		t.Fatal(err)
	}

	drivertest.AssertTreeParity(t, want, got)
	if cats := driver.SupportedCategories(loader, false); !reflect.DeepEqual(cats, []string{constant.CatalogTables, constant.CatalogViews}) {
		t.Errorf("supported = %v, want tables+views only", cats)
	}
}

func TestQueryCatalogRowsReportsScanErrorsAndSkipsRows(t *testing.T) {
	db := testSQLiteDB(t)
	if _, err := db.Exec(`CREATE TABLE t (name TEXT); INSERT INTO t VALUES ('keep'), ('skip'), ('keep2')`); err != nil {
		t.Fatal(err)
	}
	scan := func(rows *sql.Rows) (driver.CatalogRow, bool, error) {
		var name string
		if err := rows.Scan(&name); err != nil {
			return driver.CatalogRow{}, false, err
		}
		return driver.CatalogRow{Schema: "main", Name: name, Category: constant.CatalogTables}, name != "skip", nil
	}

	rows, err := driver.QueryCatalogRows(context.Background(), db, `SELECT name FROM t ORDER BY rowid`, scan)
	if err != nil || len(rows) != 2 || rows[0].Name != "keep" || rows[1].Name != "keep2" {
		t.Fatalf("rows = %+v err = %v", rows, err)
	}

	boom := errors.New("boom")
	_, err = driver.QueryCatalogRows(context.Background(), db, `SELECT name FROM t`,
		func(*sql.Rows) (driver.CatalogRow, bool, error) { return driver.CatalogRow{}, false, boom })
	if !errors.Is(err, boom) {
		t.Fatalf("err = %v, want boom", err)
	}

	if _, err = driver.QueryCatalogRows(context.Background(), db, `SELECT nope FROM missing`, scan); err == nil {
		t.Fatal("query error must be returned")
	}
}
