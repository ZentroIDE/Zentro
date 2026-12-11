// SPDX-License-Identifier: GPL-3.0-only

package driver

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"reflect"
	"testing"

	"zentro/internal/constant"
	"zentro/internal/models"
)

var discardLogger = slog.New(slog.NewTextHandler(io.Discard, nil))

// fakeLoader is a CatalogLoader whose groups return canned rows or errors.
type fakeLoader struct {
	schemas []string
	groups  []CatalogGroup
}

func (f *fakeLoader) CatalogSchemas(context.Context, *sql.DB, bool) ([]string, error) {
	return f.schemas, nil
}
func (f *fakeLoader) CatalogGroups(bool) []CatalogGroup { return f.groups }
func (f *fakeLoader) MaxParallelCatalog() int           { return 1 }

func rowsGroup(name string, categories []string, rows ...CatalogRow) CatalogGroup {
	return CatalogGroup{Name: name, Categories: categories, Fetch: func(context.Context, *sql.DB) ([]CatalogRow, error) {
		return rows, nil
	}}
}

func errGroup(name string, err error) CatalogGroup {
	return CatalogGroup{Name: name, Categories: []string{constant.CatalogTables}, Fetch: func(context.Context, *sql.DB) ([]CatalogRow, error) {
		return nil, err
	}}
}

func TestAssembleTreeFillsEveryCategoryAndFlagsNoAccess(t *testing.T) {
	rows := []CatalogRow{
		{Schema: "dbo", Name: "orders", Category: constant.CatalogTables},
		{Schema: "dbo", Name: "secret", Category: constant.CatalogTables, NoAccess: true},
		{Schema: "dbo", Name: "v_orders", Category: constant.CatalogViews},
		{Schema: "dbo", Name: "ix_orders", Category: constant.CatalogIndexes},
		{Schema: "dbo", Name: "usp_close", Category: constant.CatalogProcedures},
		{Schema: "hr", Name: "people", Category: constant.CatalogTables},
		{Schema: "sys", Name: "hidden", Category: constant.CatalogTables}, // schema not in the tree
		{Schema: "dbo", Name: "ignored", Category: "bogus"},               // unknown category
	}

	nodes := AssembleTree([]string{"dbo", "hr", "empty"}, rows)

	if len(nodes) != 3 || nodes[0].Name != "dbo" || nodes[1].Name != "hr" || nodes[2].Name != "empty" {
		t.Fatalf("schemas = %+v", nodes)
	}
	dbo := nodes[0]
	if !reflect.DeepEqual(dbo.Tables, []string{"orders", "secret"}) {
		t.Errorf("dbo tables = %v", dbo.Tables)
	}
	if !reflect.DeepEqual(dbo.NoAccess, []string{"secret"}) {
		t.Errorf("dbo no_access = %v", dbo.NoAccess)
	}
	if !reflect.DeepEqual(dbo.Views, []string{"v_orders"}) || !reflect.DeepEqual(dbo.Indexes, []string{"ix_orders"}) ||
		!reflect.DeepEqual(dbo.Procedures, []string{"usp_close"}) {
		t.Errorf("dbo = %+v", dbo)
	}
	if len(nodes[1].Tables) != 1 || len(nodes[2].Tables) != 0 || nodes[2].Tables == nil {
		t.Errorf("hr/empty tables = %v / %v (empty must be non-nil)", nodes[1].Tables, nodes[2].Tables)
	}
}

func TestFetchSchemaViaGroupsKeepsLoadingAfterANonFatalGroupError(t *testing.T) {
	loader := &fakeLoader{
		schemas: []string{"dbo"},
		groups: []CatalogGroup{
			errGroup("broken", errors.New("permission denied")),
			rowsGroup("views", []string{constant.CatalogViews}, CatalogRow{Schema: "dbo", Name: "v", Category: constant.CatalogViews}),
		},
	}

	nodes, err := FetchSchemaViaGroups(context.Background(), nil, loader, false, discardLogger)

	if err != nil {
		t.Fatalf("non-fatal group error must not fail the load: %v", err)
	}
	if len(nodes) != 1 || !reflect.DeepEqual(nodes[0].Views, []string{"v"}) {
		t.Fatalf("nodes = %+v", nodes)
	}
}

func TestFetchSchemaViaGroupsStopsOnFatalErrorAndKeepsTheCause(t *testing.T) {
	loader := &fakeLoader{
		schemas: []string{"dbo"},
		groups: []CatalogGroup{
			rowsGroup("tables", []string{constant.CatalogTables}, CatalogRow{Schema: "dbo", Name: "t", Category: constant.CatalogTables}),
			errGroup("indexes", fmt.Errorf("query: %w", context.DeadlineExceeded)),
			rowsGroup("never", []string{constant.CatalogViews}, CatalogRow{Schema: "dbo", Name: "v", Category: constant.CatalogViews}),
		},
	}

	nodes, err := FetchSchemaViaGroups(context.Background(), nil, loader, false, discardLogger)

	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("err = %v, want it to wrap DeadlineExceeded", err)
	}
	if len(nodes) != 1 || len(nodes[0].Tables) != 1 || len(nodes[0].Views) != 0 {
		t.Fatalf("partial tree = %+v", nodes)
	}
}

func TestIsFatalCatalogErr(t *testing.T) {
	cases := map[string]struct {
		err  error
		want bool
	}{
		"nil":      {nil, false},
		"deadline": {fmt.Errorf("x: %w", context.DeadlineExceeded), true},
		"canceled": {context.Canceled, true},
		"conn":     {sql.ErrConnDone, true},
		"closed":   {errors.New("sql: database is closed"), true},
		"other":    {errors.New("permission denied"), false},
	}
	for name, tc := range cases {
		if got := IsFatalCatalogErr(tc.err); got != tc.want {
			t.Errorf("%s: got %v, want %v", name, got, tc.want)
		}
	}
}

type fakeFetcher struct {
	SchemaFetcher
	calls int
}

func (f *fakeFetcher) FetchSchema(context.Context, *sql.DB, bool, *slog.Logger) ([]*models.SchemaNode, error) {
	f.calls++
	node := models.NewSchemaNode("main")
	node.Tables = []string{"a", "b"}
	node.Views = []string{"v"}
	return []*models.SchemaNode{node}, nil
}

func TestAsCatalogLoaderWrapsAWholeTreeDriverAndFetchesOnce(t *testing.T) {
	fetcher := &fakeFetcher{}
	loader := AsCatalogLoader(fetcher, discardLogger)

	nodes, err := FetchSchemaViaGroups(context.Background(), nil, loader, false, discardLogger)

	if err != nil {
		t.Fatal(err)
	}
	if fetcher.calls != 1 {
		t.Errorf("FetchSchema called %d times, want 1", fetcher.calls)
	}
	if len(nodes) != 1 || !reflect.DeepEqual(nodes[0].Tables, []string{"a", "b"}) || !reflect.DeepEqual(nodes[0].Views, []string{"v"}) {
		t.Fatalf("nodes = %+v", nodes)
	}
	if got := SupportedCategories(loader, false); !reflect.DeepEqual(got, []string{constant.CatalogTables, constant.CatalogViews}) {
		t.Errorf("supported = %v", got)
	}
	if loader.MaxParallelCatalog() != 1 {
		t.Errorf("MaxParallelCatalog = %d, want 1", loader.MaxParallelCatalog())
	}
}

func TestAsCatalogLoaderReturnsNativeLoadersUnwrapped(t *testing.T) {
	native := &fakeLoaderFetcher{}
	if got := AsCatalogLoader(native, discardLogger); got != CatalogLoader(native) {
		t.Fatalf("native CatalogLoader was wrapped: %T", got)
	}
}

type fakeLoaderFetcher struct {
	SchemaFetcher
	fakeLoader
}
