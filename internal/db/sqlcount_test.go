// SPDX-License-Identifier: GPL-3.0-only

package db

import "testing"

func TestStripTrailingOrderBy(t *testing.T) {
	cases := []struct{ name, sql, want string }{
		{"no ORDER BY", "SELECT * FROM orders", "SELECT * FROM orders"},
		{"trailing semicolon", "SELECT * FROM orders;", "SELECT * FROM orders"},
		{"ORDER BY is dropped", "SELECT * FROM orders ORDER BY id DESC", "SELECT * FROM orders"},
		{"keeps the WHERE", "SELECT * FROM orders WHERE id > 5 ORDER BY id", "SELECT * FROM orders WHERE id > 5"},
		{"keeps what follows", "SELECT * FROM orders ORDER BY id FOR UPDATE", "SELECT * FROM orders FOR UPDATE"},
		{"window ORDER BY is not the statement's", "SELECT id, row_number() OVER (ORDER BY id) FROM orders", "SELECT id, row_number() OVER (ORDER BY id) FROM orders"},
		{"not a SELECT", "UPDATE orders SET a = 1", "UPDATE orders SET a = 1"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := StripTrailingOrderBy(tc.sql); got != tc.want {
				t.Errorf("got %q, want %q", got, tc.want)
			}
		})
	}
}
