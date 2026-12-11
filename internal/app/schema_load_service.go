// SPDX-License-Identifier: GPL-3.0-only

package app

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"strings"
	"sync"
	"time"

	"zentro/internal/constant"
	"zentro/internal/driver"
	"zentro/internal/models"
	"zentro/internal/utils"
)

// schemaLoad is the live load for one profile:db. epoch tells a finishing load
// whether it is still the current one; cancel stops its queries.
type schemaLoad struct {
	epoch       uint64
	showAll     bool
	profileName string
	dbName      string
	cancel      context.CancelFunc
}

// SchemaLoadService loads a database's schema tree as catalog groups, in
// parallel, and reports each group as it lands (EventSchemaSkeleton first, then
// EventSchemaCategory or EventSchemaCategoryError per group, then the legacy
// EventSchemaLoaded). It replaces the old one-shot goroutine that ignored
// cancellation: a load now ends when its connection goes away or a newer load
// for the same target supersedes it, and a stale load never emits.
//
// Dependencies are injected as closures; there is no package-level state.
type SchemaLoadService struct {
	logger   *slog.Logger
	emitter  EventEmitter
	eventCtx func() context.Context
	getPrefs func() utils.Preferences
	// activeConn returns the live connection and its profile, so a load of the
	// active database reuses it instead of opening a second one.
	activeConn func() (*sql.DB, *models.ConnectionProfile)
	openConn   func(*models.ConnectionProfile) (*sql.DB, error)
	loaderFor  func(driverName string) (driver.CatalogLoader, bool)

	mu        sync.Mutex
	loads     map[string]*schemaLoad
	nextEpoch uint64
}

func NewSchemaLoadService(
	logger *slog.Logger,
	emitter EventEmitter,
	eventCtx func() context.Context,
	getPrefs func() utils.Preferences,
	activeConn func() (*sql.DB, *models.ConnectionProfile),
	openConn func(*models.ConnectionProfile) (*sql.DB, error),
	loaderFor func(driverName string) (driver.CatalogLoader, bool),
) *SchemaLoadService {
	if logger == nil {
		logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	}
	return &SchemaLoadService{
		logger:     logger,
		emitter:    emitter,
		eventCtx:   eventCtx,
		getPrefs:   getPrefs,
		activeConn: activeConn,
		openConn:   openConn,
		loaderFor:  loaderFor,
		loads:      make(map[string]*schemaLoad),
	}
}

// SetLogger replaces the logger; App builds its services before the real one
// exists, so Startup hands it over.
func (s *SchemaLoadService) SetLogger(logger *slog.Logger) {
	if logger != nil {
		s.logger = logger
	}
}

func schemaLoadKey(profileName, dbName string) string { return profileName + ":" + dbName }

// Load starts loading the schema of prof's dbName in the background.
// priority lists categories whose groups should be queried first (the
// explorer's current selection); the rest follow. A load already running for
// the same target is joined, unless it was started with a different
// showAllSchemas — then it would build the wrong tree, so it is superseded.
func (s *SchemaLoadService) Load(profileName, dbName string, prof *models.ConnectionProfile, priority []string) {
	key := schemaLoadKey(profileName, dbName)

	s.mu.Lock()
	if current, running := s.loads[key]; running {
		if current.showAll == prof.ShowAllSchemas {
			s.mu.Unlock()
			s.logger.Info("schema load already running, joining it", "profile", profileName, "db", dbName)
			return
		}
		current.cancel()
	}
	s.nextEpoch++
	ctx, cancel := context.WithCancel(context.Background())
	load := &schemaLoad{epoch: s.nextEpoch, showAll: prof.ShowAllSchemas, profileName: profileName, dbName: dbName, cancel: cancel}
	s.loads[key] = load
	s.mu.Unlock()

	s.logger.Info("fetching schema", "profile", profileName, "db", dbName, "epoch", load.epoch)
	go s.run(ctx, key, load, dbName, prof, priority)
}

// CancelProfile stops every load for profileName. Called before its active
// connection is closed, so those loads do not fail with "database is closed".
// Each cancelled load is announced with a Cancelled EventSchemaError: the frontend
// keeps a loading flag per target that only an event clears, so a silent
// cancel would leave the explorer on "Loading schemas..." forever.
func (s *SchemaLoadService) CancelProfile(profileName string) {
	s.mu.Lock()
	var cancelled []*schemaLoad
	for key, load := range s.loads {
		if load.profileName == profileName {
			load.cancel()
			delete(s.loads, key)
			cancelled = append(cancelled, load)
		}
	}
	s.mu.Unlock()

	for _, load := range cancelled {
		s.logger.Info("schema load cancelled", "profile", load.profileName, "db", load.dbName, "epoch", load.epoch)
		EmitVersionedEvent(s.emitter, s.eventCtx(), constant.EventSchemaError, constant.EventSchemaErrorV2, SchemaErrorEvent{
			ProfileName: load.profileName,
			DBName:      load.dbName,
			Error:       "schema load cancelled: the connection changed",
			Cancelled:   true,
		})
	}
}

// isCurrent reports whether load is still the live load for key.
func (s *SchemaLoadService) isCurrent(key string, load *schemaLoad) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.loads[key] == load
}

func (s *SchemaLoadService) finish(key string, load *schemaLoad) {
	load.cancel()
	s.mu.Lock()
	if s.loads[key] == load {
		delete(s.loads, key)
	}
	s.mu.Unlock()
}

func (s *SchemaLoadService) emitError(profileName, dbName, message string) {
	EmitVersionedEvent(s.emitter, s.eventCtx(), constant.EventSchemaError, constant.EventSchemaErrorV2, SchemaErrorEvent{
		ProfileName: profileName,
		DBName:      dbName,
		Error:       message,
	})
}

func (s *SchemaLoadService) run(ctx context.Context, key string, load *schemaLoad, dbName string, prof *models.ConnectionProfile, priority []string) {
	defer s.finish(key, load)
	profileName := load.profileName

	loader, ok := s.loaderFor(prof.Driver)
	if !ok {
		s.emitError(profileName, dbName, "driver not found")
		return
	}

	conn, release, err := s.connectionFor(profileName, dbName, prof)
	if err != nil {
		s.logger.Warn("cannot open db for schema fetch", "db", dbName, "err", err)
		if s.isCurrent(key, load) {
			s.emitError(profileName, dbName, err.Error())
		}
		return
	}
	defer release()

	timeout := time.Duration(s.getPrefs().SchemaTimeout) * time.Second
	start := time.Now()

	listCtx, listCancel := context.WithTimeout(ctx, timeout)
	names, err := loader.CatalogSchemas(listCtx, conn, prof.ShowAllSchemas)
	listCancel()
	if err != nil {
		s.failLoad(ctx, key, load, dbName, start, fmt.Errorf("list schemas: %w", err))
		return
	}

	groups := orderGroupsByPriority(loader.CatalogGroups(prof.ShowAllSchemas), priority)
	if !s.isCurrent(key, load) {
		return
	}
	s.emitter.Emit(s.eventCtx(), constant.EventSchemaSkeleton, SchemaSkeletonEvent{
		ProfileName:         profileName,
		DBName:              dbName,
		Epoch:               load.epoch,
		Schemas:             names,
		SupportedCategories: driver.SupportedCategories(loader, prof.ShowAllSchemas),
	})

	var (
		rowsMu     sync.Mutex
		allRows    []driver.CatalogRow
		firstError error
		succeeded  int
		firstDone  time.Duration
		wg         sync.WaitGroup
	)
	slots := make(chan struct{}, max(loader.MaxParallelCatalog(), 1))
	for _, group := range groups {
		wg.Add(1)
		slots <- struct{}{}
		go func(group driver.CatalogGroup) {
			defer wg.Done()
			defer func() { <-slots }()

			groupCtx, groupCancel := context.WithTimeout(ctx, timeout)
			groupStart := time.Now()
			rows, err := group.Fetch(groupCtx, conn)
			groupCancel()
			if ctx.Err() != nil || !s.isCurrent(key, load) {
				return // superseded or cancelled: say nothing
			}

			if err != nil {
				s.logger.Warn("schema group failed", "profile", profileName, "db", dbName, "group", group.Name,
					"elapsed_ms", time.Since(groupStart).Milliseconds(), "err", err)
				s.emitter.Emit(s.eventCtx(), constant.EventSchemaCategoryError, SchemaCategoryErrorEvent{
					ProfileName: profileName,
					DBName:      dbName,
					Epoch:       load.epoch,
					Group:       group.Name,
					Categories:  group.Categories,
					Error:       describeGroupError(group.Name, err),
				})
				rowsMu.Lock()
				if firstError == nil {
					firstError = err
				}
				rowsMu.Unlock()
				return
			}

			rowsMu.Lock()
			allRows = append(allRows, rows...)
			succeeded++
			if firstDone == 0 {
				firstDone = time.Since(start)
			}
			rowsMu.Unlock()

			s.emitter.Emit(s.eventCtx(), constant.EventSchemaCategory, SchemaCategoryEvent{
				ProfileName: profileName,
				DBName:      dbName,
				Epoch:       load.epoch,
				Group:       group.Name,
				Categories:  group.Categories,
				Schemas:     driver.AssembleTree(names, rows),
			})
		}(group)
	}
	wg.Wait()

	if ctx.Err() != nil || !s.isCurrent(key, load) {
		s.logger.Info("schema load superseded", "profile", profileName, "db", dbName, "epoch", load.epoch)
		return
	}

	elapsed := time.Since(start)
	// A load with no group at all is a failure; one that lost only some groups
	// is delivered partial — the category-error events say which are missing.
	if succeeded == 0 && firstError != nil {
		s.failLoad(ctx, key, load, dbName, start, firstError)
		return
	}

	tree := driver.AssembleTree(names, allRows)
	s.logger.Info("fetch schema done", "profile", profileName, "db", dbName, "driver", prof.Driver,
		"elapsed_ms", elapsed.Milliseconds(), "first_group_ms", firstDone.Milliseconds(),
		"schemas", len(tree), "objects", countSchemaObjects(tree), "groups_failed", len(groups)-succeeded)
	EmitVersionedEvent(s.emitter, s.eventCtx(), constant.EventSchemaLoaded, constant.EventSchemaLoadedV2, SchemaLoadedEvent{
		ProfileName: profileName,
		DBName:      dbName,
		Schemas:     tree,
	})
}

// failLoad reports a load that produced nothing, unless the load was cancelled
// or superseded (then its error is a side effect of that, not news).
func (s *SchemaLoadService) failLoad(ctx context.Context, key string, load *schemaLoad, dbName string, start time.Time, err error) {
	if ctx.Err() != nil || !s.isCurrent(key, load) {
		return
	}
	s.logger.Warn("fetch schema failed", "profile", load.profileName, "db", dbName,
		"elapsed_ms", time.Since(start).Milliseconds(), "err", err)
	s.emitError(load.profileName, dbName, describeGroupError("", err))
}

// connectionFor returns the active connection when it already points at
// dbName, otherwise a temporary one that lives for exactly this load.
func (s *SchemaLoadService) connectionFor(profileName, dbName string, prof *models.ConnectionProfile) (*sql.DB, func(), error) {
	if db, active := s.activeConn(); db != nil && active != nil && active.Name == profileName && active.DBName == dbName {
		return db, func() {}, nil
	}
	clone := *prof
	clone.DBName = dbName
	db, err := s.openConn(&clone)
	if err != nil {
		return nil, nil, err
	}
	return db, func() { _ = db.Close() }, nil
}

// orderGroupsByPriority puts groups that cover a priority category first,
// otherwise keeping the driver's order.
func orderGroupsByPriority(groups []driver.CatalogGroup, priority []string) []driver.CatalogGroup {
	if len(priority) == 0 {
		return groups
	}
	wanted := make(map[string]bool, len(priority))
	for _, category := range priority {
		wanted[category] = true
	}
	covers := func(group driver.CatalogGroup) bool {
		for _, category := range group.Categories {
			if wanted[category] {
				return true
			}
		}
		return false
	}
	ordered := make([]driver.CatalogGroup, 0, len(groups))
	for _, group := range groups {
		if covers(group) {
			ordered = append(ordered, group)
		}
	}
	for _, group := range groups {
		if !covers(group) {
			ordered = append(ordered, group)
		}
	}
	return ordered
}

// describeGroupError names the real cause. context errors are the common
// failure on a big database and read as "connection closed" otherwise.
func describeGroupError(group string, err error) string {
	subject := "schema load"
	if group != "" {
		subject = fmt.Sprintf("schema group %q", group)
	}
	switch {
	case errors.Is(err, context.DeadlineExceeded):
		return fmt.Sprintf("%s timed out (raise the schema timeout in settings): %v", subject, err)
	case errors.Is(err, context.Canceled):
		return fmt.Sprintf("%s was cancelled: %v", subject, err)
	case strings.Contains(err.Error(), "database is closed"):
		return fmt.Sprintf("%s stopped because the connection was closed: %v", subject, err)
	default:
		return fmt.Sprintf("%s failed: %v", subject, err)
	}
}

func countSchemaObjects(nodes []*models.SchemaNode) int {
	total := 0
	for _, node := range nodes {
		total += len(node.Tables) + len(node.Views) + len(node.MaterializedViews) + len(node.ForeignTables) +
			len(node.Indexes) + len(node.Functions) + len(node.Procedures) + len(node.Sequences) +
			len(node.DataTypes) + len(node.AggregateFunctions)
	}
	return total
}
