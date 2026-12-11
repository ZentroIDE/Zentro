// SPDX-License-Identifier: GPL-3.0-only

package sqlite

import (
	"context"
	"testing"
)

func TestFetchSchemaColumnsListsTablesAndViewsInOrder(t *testing.T) {
	db := testSQLiteDB(t)
	for _, stmt := range []string{
		`CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER, total REAL)`,
		`CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT)`,
		`CREATE VIEW user_emails AS SELECT email FROM users`,
	} {
		if _, err := db.Exec(stmt); err != nil {
			t.Fatal(err)
		}
	}

	cols, err := New().FetchSchemaColumns(context.Background(), db, "main")
	if err != nil {
		t.Fatal(err)
	}

	var got []string
	for _, c := range cols {
		got = append(got, c.Table+"."+c.Column)
		if c.Schema != "main" {
			t.Fatalf("schema = %q, want main", c.Schema)
		}
	}
	want := []string{"orders.id", "orders.user_id", "orders.total", "user_emails.email", "users.id", "users.email"}
	if len(got) != len(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("got %v, want %v", got, want)
		}
	}
	if !cols[0].IsPrimaryKey || cols[1].IsPrimaryKey {
		t.Fatalf("primary key flags wrong: %+v %+v", cols[0], cols[1])
	}
	if cols[1].DataType != "INTEGER" {
		t.Fatalf("data type = %q, want INTEGER", cols[1].DataType)
	}
}
