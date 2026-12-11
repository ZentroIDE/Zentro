// SPDX-License-Identifier: GPL-3.0-only

package driver

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync"

	"zentro/internal/constant"
	"zentro/internal/models"
)

// CatalogRow is one object of a schema tree as a catalog query reports it.
type CatalogRow struct {
	Schema   string
	Name     string
	Category string // one of the constant.Catalog* values
	// NoAccess marks a table-like object the connected user cannot SELECT from.
	NoAccess bool
}

// CatalogGroup is one catalog query covering one or more categories at once.
// A group is the unit of loading: drivers group categories by what a single
// catalog query can return (e.g. Postgres pg_class yields tables, views,
// sequences and indexes together), so requesting one of them fills the rest.
type CatalogGroup struct {
	Name       string
	Categories []string
	// Fetch returns every object of the group across all schemas in one query.
	Fetch func(ctx context.Context, db *sql.DB) ([]CatalogRow, error)
}

// CatalogLoader is an optional Port for drivers that load the schema tree as a
// handful of catalog-wide queries instead of FetchSchema's per-schema loop.
// DatabaseDriver does not embed it; callers use AsCatalogLoader, which wraps
// drivers without it. Same pattern as BackendCanceller.
type CatalogLoader interface {
	// CatalogSchemas lists the schema names of the connected database.
	CatalogSchemas(ctx context.Context, db *sql.DB, showAllSchemas bool) ([]string, error)
	// CatalogGroups returns the groups to run, in the order they should load.
	CatalogGroups(showAllSchemas bool) []CatalogGroup
	// MaxParallelCatalog bounds how many groups may run at once on one database.
	MaxParallelCatalog() int
}

// IsFatalCatalogErr reports whether err means the connection or context is
// dead, so running further catalog queries would only repeat the failure.
// *sql.DB returns an unexported "sql: database is closed" sentinel once Close
// has been called, hence the string match.
func IsFatalCatalogErr(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, sql.ErrConnDone) || errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
		return true
	}
	return strings.Contains(err.Error(), "database is closed")
}

// QueryCatalogRows runs one catalog query and collects its rows with scan,
// which returns false to skip a row. Unlike a bare loop it always checks
// rows.Err, so a mid-stream failure is reported instead of truncating silently.
func QueryCatalogRows(
	ctx context.Context,
	db *sql.DB,
	query string,
	scan func(rows *sql.Rows) (CatalogRow, bool, error),
	args ...any,
) ([]CatalogRow, error) {
	rows, err := db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []CatalogRow
	for rows.Next() {
		row, keep, err := scan(rows)
		if err != nil {
			return nil, err
		}
		if keep {
			out = append(out, row)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

// AssembleTree builds the schema tree from the schema names and catalog rows.
// Rows for a schema not in schemaNames are dropped (the group queries may scan
// system schemas the tree hides). Row order within a schema is preserved.
func AssembleTree(schemaNames []string, rows []CatalogRow) []*models.SchemaNode {
	nodes := make([]*models.SchemaNode, 0, len(schemaNames))
	byName := make(map[string]*models.SchemaNode, len(schemaNames))
	for _, name := range schemaNames {
		node := models.NewSchemaNode(name)
		nodes = append(nodes, node)
		byName[name] = node
	}
	for _, row := range rows {
		node, ok := byName[row.Schema]
		if !ok {
			continue
		}
		if !appendCatalogName(node, row.Category, row.Name) {
			continue
		}
		if row.NoAccess {
			node.NoAccess = append(node.NoAccess, row.Name)
		}
	}
	return nodes
}

func appendCatalogName(node *models.SchemaNode, category, name string) bool {
	switch category {
	case constant.CatalogTables:
		node.Tables = append(node.Tables, name)
	case constant.CatalogForeignTables:
		node.ForeignTables = append(node.ForeignTables, name)
	case constant.CatalogViews:
		node.Views = append(node.Views, name)
	case constant.CatalogMaterializedViews:
		node.MaterializedViews = append(node.MaterializedViews, name)
	case constant.CatalogIndexes:
		node.Indexes = append(node.Indexes, name)
	case constant.CatalogFunctions:
		node.Functions = append(node.Functions, name)
	case constant.CatalogProcedures:
		node.Procedures = append(node.Procedures, name)
	case constant.CatalogSequences:
		node.Sequences = append(node.Sequences, name)
	case constant.CatalogDataTypes:
		node.DataTypes = append(node.DataTypes, name)
	case constant.CatalogAggregateFunctions:
		node.AggregateFunctions = append(node.AggregateFunctions, name)
	default:
		return false
	}
	return true
}

// SupportedCategories lists the categories the loader can fill, in group order.
// This is the single source of truth for which categories a driver has.
func SupportedCategories(loader CatalogLoader, showAllSchemas bool) []string {
	var out []string
	for _, group := range loader.CatalogGroups(showAllSchemas) {
		out = append(out, group.Categories...)
	}
	return out
}

// FetchSchemaViaGroups loads the whole tree by running every group in turn.
// It is how drivers implement FetchSchema on top of CatalogLoader. A group
// that fails for a reason that is not fatal is logged and left empty so the
// rest of the tree still loads; a fatal error (closed connection, expired
// context) stops and returns the partial tree with the cause wrapped.
func FetchSchemaViaGroups(ctx context.Context, db *sql.DB, loader CatalogLoader, showAllSchemas bool, logger *slog.Logger) ([]*models.SchemaNode, error) {
	names, err := loader.CatalogSchemas(ctx, db, showAllSchemas)
	if err != nil {
		return nil, fmt.Errorf("list schemas: %w", err)
	}
	var rows []CatalogRow
	for _, group := range loader.CatalogGroups(showAllSchemas) {
		groupRows, err := group.Fetch(ctx, db)
		if err != nil {
			if IsFatalCatalogErr(err) {
				return AssembleTree(names, rows), fmt.Errorf("aborted schema fetch at group %q: %w", group.Name, err)
			}
			logger.Warn("schema: catalog group failed", "group", group.Name, "err", err)
			continue
		}
		rows = append(rows, groupRows...)
	}
	return AssembleTree(names, rows), nil
}

// wholeTreeLoader adapts a driver that only has FetchSchema (MySQL, SQLite:
// one query, tables and views only) to CatalogLoader. The tree is fetched once
// on first use and then served from memory, so it costs the same single query.
type wholeTreeLoader struct {
	fetcher SchemaFetcher
	logger  *slog.Logger

	mu    sync.Mutex
	nodes []*models.SchemaNode
	err   error
	done  bool
}

// AsCatalogLoader returns d as a CatalogLoader, wrapping it when it does not
// implement the port itself. The wrapper holds one tree, so build one per load.
func AsCatalogLoader(d SchemaFetcher, logger *slog.Logger) CatalogLoader {
	if loader, ok := d.(CatalogLoader); ok {
		return loader
	}
	return &wholeTreeLoader{fetcher: d, logger: logger}
}

func (w *wholeTreeLoader) load(ctx context.Context, db *sql.DB, showAllSchemas bool) ([]*models.SchemaNode, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if !w.done {
		w.nodes, w.err = w.fetcher.FetchSchema(ctx, db, showAllSchemas, w.logger)
		w.done = true
	}
	return w.nodes, w.err
}

func (w *wholeTreeLoader) CatalogSchemas(ctx context.Context, db *sql.DB, showAllSchemas bool) ([]string, error) {
	nodes, err := w.load(ctx, db, showAllSchemas)
	if err != nil {
		return nil, err
	}
	names := make([]string, len(nodes))
	for i, node := range nodes {
		names[i] = node.Name
	}
	return names, nil
}

func (w *wholeTreeLoader) CatalogGroups(showAllSchemas bool) []CatalogGroup {
	return []CatalogGroup{{
		Name:       "tree",
		Categories: []string{constant.CatalogTables, constant.CatalogViews},
		Fetch: func(ctx context.Context, db *sql.DB) ([]CatalogRow, error) {
			nodes, err := w.load(ctx, db, showAllSchemas)
			if err != nil {
				return nil, err
			}
			var rows []CatalogRow
			for _, node := range nodes {
				for _, name := range node.Tables {
					rows = append(rows, CatalogRow{Schema: node.Name, Name: name, Category: constant.CatalogTables})
				}
				for _, name := range node.Views {
					rows = append(rows, CatalogRow{Schema: node.Name, Name: name, Category: constant.CatalogViews})
				}
			}
			return rows, nil
		},
	}}
}

// MaxParallelCatalog is 1: there is a single group, and SQLite has one connection.
func (w *wholeTreeLoader) MaxParallelCatalog() int { return 1 }
