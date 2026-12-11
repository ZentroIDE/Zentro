// SPDX-License-Identifier: GPL-3.0-only

package postgres

import (
	"context"
	"database/sql"
	"fmt"

	"zentro/internal/constant"
	"zentro/internal/driver"
)

// pgUserSchemaFilter hides the built-in schemas unless the profile asks for all
// of them. Shared by the schema list and every group query so a group never
// scans catalog rows (pg_catalog alone has hundreds of functions) that the tree
// would drop anyway.
const pgUserSchemaFilter = `n.nspname NOT IN ('information_schema','pg_catalog','pg_toast')
	AND n.nspname NOT LIKE 'pg_%'`

// pgRelkindCategory maps pg_class.relkind to its catalog category. Indexes are
// handled by the caller (they need the owning relation's kind too).
func pgRelkindCategory(relkind string) (string, bool) {
	switch relkind {
	case "r", "p":
		return constant.CatalogTables, true
	case "f":
		return constant.CatalogForeignTables, true
	case "v":
		return constant.CatalogViews, true
	case "m":
		return constant.CatalogMaterializedViews, true
	case "S":
		return constant.CatalogSequences, true
	case "i", "I":
		return constant.CatalogIndexes, true
	default:
		return "", false
	}
}

// pgProcCategory maps pg_proc.prokind to its catalog category.
func pgProcCategory(prokind string) (string, bool) {
	switch prokind {
	case "f":
		return constant.CatalogFunctions, true
	case "p":
		return constant.CatalogProcedures, true
	case "a":
		return constant.CatalogAggregateFunctions, true
	default:
		return "", false
	}
}

// pgSelectable reports whether relkind is a table-like object whose SELECT
// privilege decides NoAccess.
func pgSelectable(relkind string) bool {
	switch relkind {
	case "r", "p", "v", "m", "f":
		return true
	default:
		return false
	}
}

// CatalogSchemas lists the schemas of the connected database.
func (d *PostgresDriver) CatalogSchemas(ctx context.Context, db *sql.DB, showAllSchemas bool) ([]string, error) {
	query := `SELECT n.nspname FROM pg_catalog.pg_namespace n`
	if !showAllSchemas {
		query += " WHERE " + pgUserSchemaFilter
	}
	query += " ORDER BY n.nspname"

	rows, err := db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("list schemas: %w", err)
	}
	defer rows.Close()

	var names []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, fmt.Errorf("scan schema: %w", err)
		}
		names = append(names, name)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("schema rows error: %w", err)
	}
	return names, nil
}

// CatalogGroups returns the three catalog-wide queries that replace the old
// nine-queries-per-schema loop. pg_class carries tables, views, matviews,
// foreign tables, sequences and indexes in one pass.
func (d *PostgresDriver) CatalogGroups(showAllSchemas bool) []driver.CatalogGroup {
	schemaFilter := ""
	if !showAllSchemas {
		schemaFilter = " AND " + pgUserSchemaFilter
	}

	return []driver.CatalogGroup{
		{
			Name: "relations",
			Categories: []string{
				constant.CatalogTables, constant.CatalogForeignTables, constant.CatalogViews,
				constant.CatalogMaterializedViews, constant.CatalogSequences, constant.CatalogIndexes,
			},
			Fetch: func(ctx context.Context, db *sql.DB) ([]driver.CatalogRow, error) {
				// An index only counts when it belongs to a table, matview or
				// partitioned table — same set pg_indexes reports; toast and
				// other internal indexes stay out.
				return driver.QueryCatalogRows(ctx, db, `
					SELECT n.nspname, c.relname, c.relkind::text,
					       CASE WHEN c.relkind IN ('r','p','v','m','f')
					            THEN has_table_privilege(c.oid, 'SELECT')
					            ELSE true END
					FROM pg_class c
					JOIN pg_namespace n ON n.oid = c.relnamespace
					LEFT JOIN pg_index x ON x.indexrelid = c.oid
					LEFT JOIN pg_class t ON t.oid = x.indrelid
					WHERE c.relkind IN ('r','p','v','m','f','S','i','I')
					  AND (c.relkind NOT IN ('i','I') OR t.relkind IN ('r','m','p'))`+schemaFilter+`
					ORDER BY n.nspname, c.relname
				`, func(rows *sql.Rows) (driver.CatalogRow, bool, error) {
					var schema, name, relkind string
					var canSelect bool
					if err := rows.Scan(&schema, &name, &relkind, &canSelect); err != nil {
						return driver.CatalogRow{}, false, err
					}
					category, ok := pgRelkindCategory(relkind)
					return driver.CatalogRow{
						Schema:   schema,
						Name:     name,
						Category: category,
						NoAccess: pgSelectable(relkind) && !canSelect,
					}, ok, nil
				})
			},
		},
		{
			Name: "routines",
			Categories: []string{
				constant.CatalogFunctions, constant.CatalogProcedures, constant.CatalogAggregateFunctions,
			},
			Fetch: func(ctx context.Context, db *sql.DB) ([]driver.CatalogRow, error) {
				return driver.QueryCatalogRows(ctx, db, `
					SELECT n.nspname, p.proname, p.prokind::text
					FROM pg_proc p
					JOIN pg_namespace n ON n.oid = p.pronamespace
					WHERE p.prokind IN ('f','p','a')`+schemaFilter+`
					ORDER BY n.nspname, p.proname
				`, func(rows *sql.Rows) (driver.CatalogRow, bool, error) {
					var schema, name, prokind string
					if err := rows.Scan(&schema, &name, &prokind); err != nil {
						return driver.CatalogRow{}, false, err
					}
					category, ok := pgProcCategory(prokind)
					return driver.CatalogRow{Schema: schema, Name: name, Category: category}, ok, nil
				})
			},
		},
		{
			Name:       "data_types",
			Categories: []string{constant.CatalogDataTypes},
			Fetch: func(ctx context.Context, db *sql.DB) ([]driver.CatalogRow, error) {
				return driver.QueryCatalogRows(ctx, db, `
					SELECT n.nspname, t.typname
					FROM pg_type t
					JOIN pg_namespace n ON n.oid = t.typnamespace
					WHERE t.typtype IN ('c', 'e')
					  AND (t.typrelid = 0 OR EXISTS (
					      SELECT 1 FROM pg_class c
					      WHERE c.oid = t.typrelid AND c.relkind = 'c'
					  ))`+schemaFilter+`
					ORDER BY n.nspname, t.typname
				`, func(rows *sql.Rows) (driver.CatalogRow, bool, error) {
					var schema, name string
					if err := rows.Scan(&schema, &name); err != nil {
						return driver.CatalogRow{}, false, err
					}
					return driver.CatalogRow{Schema: schema, Name: name, Category: constant.CatalogDataTypes}, true, nil
				})
			},
		},
	}
}

// MaxParallelCatalog keeps catalog loading to two connections so it cannot
// starve the user's own queries on a small pool.
func (d *PostgresDriver) MaxParallelCatalog() int { return 2 }
