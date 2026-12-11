// SPDX-License-Identifier: GPL-3.0-only

// Package drivertest holds helpers shared by driver tests.
package drivertest

import (
	"sort"
	"testing"

	"zentro/internal/constant"
	"zentro/internal/models"
)

func categoryNames(node *models.SchemaNode, category string) []string {
	var names []string
	switch category {
	case constant.CatalogTables:
		names = node.Tables
	case constant.CatalogForeignTables:
		names = node.ForeignTables
	case constant.CatalogViews:
		names = node.Views
	case constant.CatalogMaterializedViews:
		names = node.MaterializedViews
	case constant.CatalogIndexes:
		names = node.Indexes
	case constant.CatalogFunctions:
		names = node.Functions
	case constant.CatalogProcedures:
		names = node.Procedures
	case constant.CatalogSequences:
		names = node.Sequences
	case constant.CatalogDataTypes:
		names = node.DataTypes
	case constant.CatalogAggregateFunctions:
		names = node.AggregateFunctions
	}
	out := append([]string(nil), names...)
	sort.Strings(out)
	return out
}

// AssertTreeParity fails the test when grouped differs from legacy. Both trees
// must list the same schemas; per category the grouped names must equal the
// legacy ones, except that categories in extrasAllowed may list additional
// objects as long as each one is flagged NoAccess (the legacy loaders hid
// objects the user had no privilege on; the grouped loader lists them).
func AssertTreeParity(t *testing.T, legacy, grouped []*models.SchemaNode, extrasAllowed ...string) {
	t.Helper()
	if len(legacy) != len(grouped) {
		t.Fatalf("schema count: legacy %d, grouped %d", len(legacy), len(grouped))
	}
	allowed := map[string]bool{}
	for _, category := range extrasAllowed {
		allowed[category] = true
	}
	categories := []string{
		constant.CatalogTables, constant.CatalogForeignTables, constant.CatalogViews,
		constant.CatalogMaterializedViews, constant.CatalogIndexes, constant.CatalogFunctions,
		constant.CatalogProcedures, constant.CatalogSequences, constant.CatalogDataTypes,
		constant.CatalogAggregateFunctions,
	}
	for i := range legacy {
		if legacy[i].Name != grouped[i].Name {
			t.Fatalf("schema #%d: legacy %q, grouped %q", i, legacy[i].Name, grouped[i].Name)
		}
		noAccess := map[string]bool{}
		for _, name := range grouped[i].NoAccess {
			noAccess[name] = true
		}
		for _, category := range categories {
			want := categoryNames(legacy[i], category)
			got := categoryNames(grouped[i], category)
			if !allowed[category] {
				if !equal(want, got) {
					t.Errorf("schema %q %s: legacy %v, grouped %v", legacy[i].Name, category, want, got)
				}
				continue
			}
			have := map[string]int{}
			for _, name := range got {
				have[name]++
			}
			for _, name := range want {
				if have[name] == 0 {
					t.Errorf("schema %q %s: %q listed by legacy, missing from grouped", legacy[i].Name, category, name)
					continue
				}
				have[name]--
			}
			for name, extra := range have {
				if extra > 0 && !noAccess[name] {
					t.Errorf("schema %q %s: %q is extra in grouped but not flagged NoAccess", legacy[i].Name, category, name)
				}
			}
		}
	}
}

func equal(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}
