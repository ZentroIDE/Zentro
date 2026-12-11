// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"zentro/internal/constant"
	catalog "zentro/internal/driver"
	"zentro/internal/models"
	"zentro/internal/utils"
)

// stubConnector yields a *sql.DB that never reaches a server; tests only need
// to observe whether it was closed.
type stubConnector struct{}

func (stubConnector) Connect(context.Context) (driver.Conn, error) {
	return nil, errors.New("stub: no server")
}
func (stubConnector) Driver() driver.Driver { return nil }

func newStubDB() *sql.DB { return sql.OpenDB(stubConnector{}) }

func isClosed(db *sql.DB) bool {
	err := db.Ping()
	return err != nil && strings.Contains(err.Error(), "database is closed")
}

type schemaFakeLoader struct {
	schemas  []string
	groups   []catalog.CatalogGroup
	parallel int
}

func (f *schemaFakeLoader) CatalogSchemas(context.Context, *sql.DB, bool) ([]string, error) {
	return f.schemas, nil
}
func (f *schemaFakeLoader) CatalogGroups(bool) []catalog.CatalogGroup { return f.groups }
func (f *schemaFakeLoader) MaxParallelCatalog() int                   { return f.parallel }

func fakeGroup(name, category string, fetch func(ctx context.Context) ([]catalog.CatalogRow, error)) catalog.CatalogGroup {
	return catalog.CatalogGroup{
		Name:       name,
		Categories: []string{category},
		Fetch:      func(ctx context.Context, _ *sql.DB) ([]catalog.CatalogRow, error) { return fetch(ctx) },
	}
}

func okRows(category string, names ...string) func(context.Context) ([]catalog.CatalogRow, error) {
	return func(context.Context) ([]catalog.CatalogRow, error) {
		rows := make([]catalog.CatalogRow, len(names))
		for i, name := range names {
			rows[i] = catalog.CatalogRow{Schema: "dbo", Name: name, Category: category}
		}
		return rows, nil
	}
}

type recordedEvent struct {
	name    string
	payload any
}

type schemaLoadHarness struct {
	svc      *SchemaLoadService
	loader   *schemaFakeLoader
	mu       sync.Mutex
	events   []recordedEvent
	done     chan struct{} // closed on the first schema:loaded or schema:error
	doneOnce sync.Once
	opened   []*sql.DB
	active   *sql.DB
	activeAs *models.ConnectionProfile
}

func newSchemaLoadHarness(loader *schemaFakeLoader) *schemaLoadHarness {
	h := &schemaLoadHarness{loader: loader, done: make(chan struct{})}
	em := funcEventEmitter{fn: func(_ context.Context, name string, payload any) {
		h.mu.Lock()
		h.events = append(h.events, recordedEvent{name, payload})
		h.mu.Unlock()
		if name == constant.EventSchemaLoaded || name == constant.EventSchemaError {
			h.doneOnce.Do(func() { close(h.done) })
		}
	}}
	h.svc = NewSchemaLoadService(
		utils.NewLogger(nil), em,
		context.Background,
		func() utils.Preferences { return utils.Preferences{SchemaTimeout: 5} },
		func() (*sql.DB, *models.ConnectionProfile) { return h.active, h.activeAs },
		func(*models.ConnectionProfile) (*sql.DB, error) {
			db := newStubDB()
			h.mu.Lock()
			h.opened = append(h.opened, db)
			h.mu.Unlock()
			return db, nil
		},
		func(string) (catalog.CatalogLoader, bool) { return loader, true },
	)
	return h
}

func (h *schemaLoadHarness) wait(t *testing.T) {
	t.Helper()
	select {
	case <-h.done:
	case <-time.After(3 * time.Second):
		t.Fatal("timeout waiting for schema:loaded / schema:error")
	}
}

func (h *schemaLoadHarness) idle(t *testing.T) {
	t.Helper()
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		h.svc.mu.Lock()
		n := len(h.svc.loads)
		h.svc.mu.Unlock()
		if n == 0 {
			return
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatal("load did not finish")
}

func (h *schemaLoadHarness) names() []string {
	h.mu.Lock()
	defer h.mu.Unlock()
	out := make([]string, len(h.events))
	for i, e := range h.events {
		out[i] = e.name
	}
	return out
}

func (h *schemaLoadHarness) categoryGroups() []string {
	h.mu.Lock()
	defer h.mu.Unlock()
	var out []string
	for _, e := range h.events {
		if e.name == constant.EventSchemaCategory {
			out = append(out, e.payload.(SchemaCategoryEvent).Group)
		}
	}
	return out
}

func testProfile() *models.ConnectionProfile {
	return &models.ConnectionProfile{Name: "p", Driver: "fake", DBName: "db"}
}

func TestSchemaLoadEmitsSkeletonThenEachCategoryThenLoaded(t *testing.T) {
	h := newSchemaLoadHarness(&schemaFakeLoader{
		schemas:  []string{"dbo"},
		parallel: 1,
		groups: []catalog.CatalogGroup{
			fakeGroup("tables", constant.CatalogTables, okRows(constant.CatalogTables, "orders")),
			fakeGroup("views", constant.CatalogViews, okRows(constant.CatalogViews, "v")),
		},
	})

	h.svc.Load("p", "db", testProfile(), nil)
	h.wait(t)
	h.idle(t)

	got := strings.Join(h.names(), ",")
	// schema:loaded (+ v2) closes the sequence.
	want := constant.EventSchemaSkeleton + "," + constant.EventSchemaCategory + "," + constant.EventSchemaCategory + "," +
		constant.EventSchemaLoaded + "," + constant.EventSchemaLoadedV2
	if got != want {
		t.Fatalf("events = %s\nwant     %s", got, want)
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	skeleton := h.events[0].payload.(SchemaSkeletonEvent)
	if len(skeleton.SupportedCategories) != 2 || skeleton.Epoch == 0 {
		t.Errorf("skeleton = %+v", skeleton)
	}
	loaded := h.events[3].payload.(map[string]any)["schemas"].([]*models.SchemaNode)
	if len(loaded) != 1 || len(loaded[0].Tables) != 1 || len(loaded[0].Views) != 1 {
		t.Errorf("loaded tree = %+v", loaded[0])
	}
}

func TestSchemaLoadQueriesPriorityCategoriesFirst(t *testing.T) {
	h := newSchemaLoadHarness(&schemaFakeLoader{
		schemas:  []string{"dbo"},
		parallel: 1,
		groups: []catalog.CatalogGroup{
			fakeGroup("tables", constant.CatalogTables, okRows(constant.CatalogTables, "t")),
			fakeGroup("indexes", constant.CatalogIndexes, okRows(constant.CatalogIndexes, "ix")),
			fakeGroup("views", constant.CatalogViews, okRows(constant.CatalogViews, "v")),
		},
	})

	h.svc.Load("p", "db", testProfile(), []string{constant.CatalogViews})
	h.wait(t)
	h.idle(t)

	if got := strings.Join(h.categoryGroups(), ","); got != "views,tables,indexes" {
		t.Fatalf("group order = %s, want views,tables,indexes", got)
	}
}

func TestSchemaLoadRunsGroupsInParallelUpToTheLimit(t *testing.T) {
	var running, peak atomic.Int32
	slow := func(ctx context.Context) ([]catalog.CatalogRow, error) {
		now := running.Add(1)
		for {
			old := peak.Load()
			if now <= old || peak.CompareAndSwap(old, now) {
				break
			}
		}
		time.Sleep(40 * time.Millisecond)
		running.Add(-1)
		return nil, nil
	}
	groups := make([]catalog.CatalogGroup, 4)
	for i, category := range []string{constant.CatalogTables, constant.CatalogViews, constant.CatalogIndexes, constant.CatalogFunctions} {
		groups[i] = fakeGroup(category, category, slow)
	}
	h := newSchemaLoadHarness(&schemaFakeLoader{schemas: []string{"dbo"}, parallel: 2, groups: groups})

	h.svc.Load("p", "db", testProfile(), nil)
	h.wait(t)
	h.idle(t)

	if peak.Load() != 2 {
		t.Fatalf("peak concurrency = %d, want 2", peak.Load())
	}
}

func TestSchemaLoadDeliversPartialTreeWhenOneGroupFails(t *testing.T) {
	h := newSchemaLoadHarness(&schemaFakeLoader{
		schemas:  []string{"dbo"},
		parallel: 1,
		groups: []catalog.CatalogGroup{
			fakeGroup("tables", constant.CatalogTables, okRows(constant.CatalogTables, "t")),
			fakeGroup("indexes", constant.CatalogIndexes, func(context.Context) ([]catalog.CatalogRow, error) {
				return nil, errors.New("permission denied")
			}),
		},
	})

	h.svc.Load("p", "db", testProfile(), nil)
	h.wait(t)
	h.idle(t)

	names := strings.Join(h.names(), ",")
	if !strings.Contains(names, constant.EventSchemaCategoryError) || !strings.Contains(names, constant.EventSchemaLoaded) {
		t.Fatalf("events = %s, want a category-error and a loaded", names)
	}
	if strings.Contains(names, constant.EventSchemaError+",") || strings.HasSuffix(names, constant.EventSchemaError) {
		t.Fatalf("a partial load must not emit schema:error: %s", names)
	}
}

func TestSchemaLoadReportsErrorWhenEveryGroupFails(t *testing.T) {
	h := newSchemaLoadHarness(&schemaFakeLoader{
		schemas:  []string{"dbo"},
		parallel: 1,
		groups: []catalog.CatalogGroup{
			fakeGroup("tables", constant.CatalogTables, func(context.Context) ([]catalog.CatalogRow, error) {
				return nil, context.DeadlineExceeded
			}),
		},
	})

	h.svc.Load("p", "db", testProfile(), nil)
	h.wait(t)
	h.idle(t)

	h.mu.Lock()
	defer h.mu.Unlock()
	var message string
	for _, e := range h.events {
		if e.name == constant.EventSchemaErrorV2 {
			message = e.payload.(SchemaErrorEvent).Error
		}
	}
	if !strings.Contains(message, "timed out") {
		t.Fatalf("error = %q, want it to say the load timed out", message)
	}
}

func TestSchemaLoadCancelProfileStopsTheLoadAndTellsTheFrontend(t *testing.T) {
	started := make(chan struct{})
	h := newSchemaLoadHarness(&schemaFakeLoader{
		schemas:  []string{"dbo"},
		parallel: 1,
		groups: []catalog.CatalogGroup{
			fakeGroup("tables", constant.CatalogTables, func(ctx context.Context) ([]catalog.CatalogRow, error) {
				close(started)
				<-ctx.Done()
				return nil, ctx.Err()
			}),
		},
	})

	h.svc.Load("p", "db", testProfile(), nil)
	<-started
	h.svc.CancelProfile("p")
	h.idle(t)
	time.Sleep(30 * time.Millisecond)

	// The frontend's loading flag is only cleared by an event, so a cancel
	// must be announced — once, flagged Cancelled, and with no loaded/category events.
	cancelled := 0
	for _, e := range h.events {
		switch e.name {
		case constant.EventSchemaLoaded, constant.EventSchemaCategory, constant.EventSchemaCategoryError:
			t.Fatalf("a cancelled load emitted %s", e.name)
		case constant.EventSchemaErrorV2:
			if e.payload.(SchemaErrorEvent).Cancelled {
				cancelled++
			}
		}
	}
	if cancelled != 1 {
		t.Fatalf("cancelled schema:error emitted %d times, want 1", cancelled)
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	if len(h.opened) != 1 || !isClosed(h.opened[0]) {
		t.Fatalf("temp connection must be closed after cancel; opened=%d", len(h.opened))
	}
}

func TestSchemaLoadJoinsARunningLoadForTheSameTarget(t *testing.T) {
	release := make(chan struct{})
	var fetches atomic.Int32
	h := newSchemaLoadHarness(&schemaFakeLoader{
		schemas:  []string{"dbo"},
		parallel: 1,
		groups: []catalog.CatalogGroup{
			fakeGroup("tables", constant.CatalogTables, func(context.Context) ([]catalog.CatalogRow, error) {
				fetches.Add(1)
				<-release
				return nil, nil
			}),
		},
	})

	h.svc.Load("p", "db", testProfile(), nil)
	h.svc.Load("p", "db", testProfile(), nil)
	h.svc.Load("p", "db", testProfile(), nil)
	close(release)
	h.wait(t)
	h.idle(t)

	if fetches.Load() != 1 {
		t.Fatalf("group fetched %d times, want 1 (joined)", fetches.Load())
	}
	if len(h.opened) != 1 {
		t.Fatalf("opened %d connections, want 1", len(h.opened))
	}
}

func TestSchemaLoadSupersededByADifferentShowAllSchemasDropsTheOldResult(t *testing.T) {
	var calls atomic.Int32
	firstStarted := make(chan struct{})
	h := newSchemaLoadHarness(&schemaFakeLoader{
		schemas:  []string{"dbo"},
		parallel: 1,
		groups: []catalog.CatalogGroup{
			fakeGroup("tables", constant.CatalogTables, func(ctx context.Context) ([]catalog.CatalogRow, error) {
				if calls.Add(1) == 1 {
					close(firstStarted)
					<-ctx.Done()
					return nil, ctx.Err()
				}
				return okRows(constant.CatalogTables, "second")(ctx)
			}),
		},
	})

	first := testProfile()
	h.svc.Load("p", "db", first, nil)
	<-firstStarted
	second := testProfile()
	second.ShowAllSchemas = true
	h.svc.Load("p", "db", second, nil)
	h.wait(t)
	h.idle(t)

	loaded := 0
	for _, name := range h.names() {
		if name == constant.EventSchemaLoaded {
			loaded++
		}
	}
	if loaded != 1 {
		t.Fatalf("schema:loaded emitted %d times, want 1 (only the newer load)", loaded)
	}
}

func TestSchemaLoadReusesTheActiveConnectionAndLeavesItOpen(t *testing.T) {
	h := newSchemaLoadHarness(&schemaFakeLoader{
		schemas:  []string{"dbo"},
		parallel: 1,
		groups:   []catalog.CatalogGroup{fakeGroup("tables", constant.CatalogTables, okRows(constant.CatalogTables, "t"))},
	})
	h.active = newStubDB()
	h.activeAs = testProfile()

	h.svc.Load("p", "db", testProfile(), nil)
	h.wait(t)
	h.idle(t)

	if len(h.opened) != 0 {
		t.Fatalf("opened %d temp connections, want 0 (active reused)", len(h.opened))
	}
	if isClosed(h.active) {
		t.Fatal("the active connection must not be closed by a load")
	}
}

func TestDescribeGroupErrorNamesTheRealCause(t *testing.T) {
	cases := map[string]error{
		"timed out":             context.DeadlineExceeded,
		"was cancelled":         context.Canceled,
		"connection was closed": errors.New("sql: database is closed"),
		"failed":                errors.New("boom"),
	}
	for want, err := range cases {
		if got := describeGroupError("indexes", err); !strings.Contains(got, want) || !strings.Contains(got, "indexes") {
			t.Errorf("describeGroupError(%v) = %q, want %q", err, got, want)
		}
	}
}

// App builds its services with a nil logger and only hands the real one over in
// Startup; a load that starts before that (or a service built that way) must
// not panic on it.
func TestSchemaLoadToleratesTheNilLoggerAppConstructsServicesWith(t *testing.T) {
	profile := &models.ConnectionProfile{Name: "p", Driver: "unsupported-driver", DBName: "db"}
	errs := make(chan SchemaErrorEvent, 1)
	em := funcEventEmitter{fn: func(_ context.Context, name string, payload any) {
		if e, ok := payload.(SchemaErrorEvent); ok && name == constant.EventSchemaErrorV2 {
			errs <- e
		}
	}}
	svc := NewConnectionService(
		context.Background(), nil,
		func() utils.Preferences { return utils.Preferences{SchemaTimeout: 1} },
		func() *sql.DB { return nil },
		func() *models.ConnectionProfile { return profile },
		func() error { return nil },
		func(*sql.DB, *models.ConnectionProfile) {},
		em,
	)

	if err := svc.FetchDatabaseSchema("p", "db", profile); err != nil {
		t.Fatal(err)
	}
	select {
	case <-errs:
	case <-time.After(3 * time.Second):
		t.Fatal("timeout waiting for schema:error")
	}
	svc.cancelSchemaLoads() // the other nil-logger path the panics came from
}
