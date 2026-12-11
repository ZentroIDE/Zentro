// SPDX-License-Identifier: GPL-3.0-only

package mssql

import (
	"context"
	"database/sql"
	"fmt"
	"strings"

	"zentro/internal/constant"
	"zentro/internal/driver"
)

// mssqlSystemSchemaFilter hides the built-in schemas unless the profile asks
// for all of them. Shared by the schema list and every group query so a group
// never scans catalog rows the tree would drop anyway.
const mssqlSystemSchemaFilter = `s.name NOT IN (
	'sys','INFORMATION_SCHEMA','guest',
	'db_owner','db_accessadmin','db_securityadmin',
	'db_ddladmin','db_backupoperator',
	'db_datareader','db_datawriter',
	'db_denydatareader','db_denydatawriter'
)`

// mssqlObjectCategory maps sys.objects.type to its catalog category.
func mssqlObjectCategory(objectType string) (string, bool) {
	// sys.objects.type is char(2), so the driver returns "U " with padding.
	switch strings.TrimSpace(objectType) {
	case "U":
		return constant.CatalogTables, true
	case "V":
		return constant.CatalogViews, true
	case "FN", "IF", "TF", "FS", "FT":
		return constant.CatalogFunctions, true
	case "P", "PC", "X":
		return constant.CatalogProcedures, true
	default:
		return "", false
	}
}

// CatalogSchemas lists the schemas of the connected database.
func (d *MSSQLDriver) CatalogSchemas(ctx context.Context, db *sql.DB, showAllSchemas bool) ([]string, error) {
	query := "SELECT s.name FROM sys.schemas s"
	if !showAllSchemas {
		query += " WHERE " + mssqlSystemSchemaFilter
	}
	query += " ORDER BY s.name"

	rows, err := db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("list schema: %w", err)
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
// six-queries-per-schema loop. sys.objects carries tables, views, functions and
// procedures in one pass; indexes and user-defined types are separate because
// they read other catalog views (and sys.indexes is the heaviest).
func (d *MSSQLDriver) CatalogGroups(showAllSchemas bool) []driver.CatalogGroup {
	schemaFilter := ""
	if !showAllSchemas {
		schemaFilter = " AND " + mssqlSystemSchemaFilter
	}

	return []driver.CatalogGroup{
		{
			Name: "objects",
			Categories: []string{
				constant.CatalogTables, constant.CatalogViews,
				constant.CatalogFunctions, constant.CatalogProcedures,
			},
			Fetch: func(ctx context.Context, db *sql.DB) ([]driver.CatalogRow, error) {
				// HAS_PERMS_BY_NAME is 0 when the user cannot SELECT and NULL when the
				// object cannot be resolved; only 0 marks it NoAccess.
				return driver.QueryCatalogRows(ctx, db, `
					SELECT s.name, o.name, o.type,
					       CASE WHEN o.type IN ('U','V')
					            THEN HAS_PERMS_BY_NAME(QUOTENAME(s.name) + '.' + QUOTENAME(o.name), 'OBJECT', 'SELECT')
					            ELSE 1 END
					FROM sys.objects o
					JOIN sys.schemas s ON o.schema_id = s.schema_id
					WHERE o.type IN ('U','V','FN','IF','TF','FS','FT','P','PC','X')`+schemaFilter+`
					ORDER BY s.name, o.name
				`, func(rows *sql.Rows) (driver.CatalogRow, bool, error) {
					var schema, name, objectType string
					var canSelect sql.NullInt64
					if err := rows.Scan(&schema, &name, &objectType, &canSelect); err != nil {
						return driver.CatalogRow{}, false, err
					}
					category, ok := mssqlObjectCategory(objectType)
					return driver.CatalogRow{
						Schema:   schema,
						Name:     name,
						Category: category,
						NoAccess: canSelect.Valid && canSelect.Int64 == 0,
					}, ok, nil
				})
			},
		},
		{
			Name:       "indexes",
			Categories: []string{constant.CatalogIndexes},
			Fetch: func(ctx context.Context, db *sql.DB) ([]driver.CatalogRow, error) {
				return driver.QueryCatalogRows(ctx, db, `
					SELECT DISTINCT s.name, i.name
					FROM sys.indexes i
					JOIN sys.tables t ON i.object_id = t.object_id
					JOIN sys.schemas s ON t.schema_id = s.schema_id
					WHERE i.name IS NOT NULL
					  AND i.is_hypothetical = 0`+schemaFilter+`
					ORDER BY s.name, i.name
				`, scanMSSQLNameRow(constant.CatalogIndexes))
			},
		},
		{
			Name:       "data_types",
			Categories: []string{constant.CatalogDataTypes},
			Fetch: func(ctx context.Context, db *sql.DB) ([]driver.CatalogRow, error) {
				return driver.QueryCatalogRows(ctx, db, `
					SELECT s.name, t.name
					FROM sys.types t
					JOIN sys.schemas s ON t.schema_id = s.schema_id
					WHERE t.is_user_defined = 1`+schemaFilter+`
					ORDER BY s.name, t.name
				`, scanMSSQLNameRow(constant.CatalogDataTypes))
			},
		},
	}
}

// MaxParallelCatalog keeps catalog loading to two connections so it cannot
// starve the user's own queries on a small pool.
func (d *MSSQLDriver) MaxParallelCatalog() int { return 2 }

func scanMSSQLNameRow(category string) func(rows *sql.Rows) (driver.CatalogRow, bool, error) {
	return func(rows *sql.Rows) (driver.CatalogRow, bool, error) {
		var schema, name string
		if err := rows.Scan(&schema, &name); err != nil {
			return driver.CatalogRow{}, false, err
		}
		return driver.CatalogRow{Schema: schema, Name: name, Category: category}, true, nil
	}
}
