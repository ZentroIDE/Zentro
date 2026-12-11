// SPDX-License-Identifier: GPL-3.0-only

package postgres

import (
	"context"
	"database/sql"
	"fmt"
	"log/slog"

	"zentro/internal/driver"
	"zentro/internal/models"
)

// FetchDatabases lists all databases on the server and fetches schemas for currentDB.
func (d *PostgresDriver) FetchDatabases(ctx context.Context, db *sql.DB, currentDB string, showAllSchemas bool, logger *slog.Logger) ([]*models.DatabaseInfo, error) {
	actualDB := currentDB
	if err := db.QueryRowContext(ctx, "SELECT current_database()").Scan(&actualDB); err != nil {
		logger.Warn("current_database() failed, using profile DBName", "fallback", currentDB, "err", err)
		actualDB = currentDB
	}
	logger.Info("postgres FetchDatabases",
		"profile_dbname", currentDB,
		"actual_current_db", actualDB,
	)

	dbInfos := d.listDatabases(ctx, db, actualDB, logger)

	for _, info := range dbInfos {
		if info.Name == actualDB {
			schemas, err := d.FetchSchema(ctx, db, showAllSchemas, logger)
			if err != nil {
				logger.Warn("fetch schemas failed", "db", actualDB, "err", err)
			} else {
				info.Schemas = schemas
				logger.Info("schemas fetched for current db", "db", actualDB, "schema_count", len(schemas))
			}
			break
		}
	}
	logger.Info("FetchDatabases returning", "total_dbs", len(dbInfos))
	return dbInfos, nil
}

// listDatabases queries all visible databases using pg_database.
func (d *PostgresDriver) listDatabases(ctx context.Context, db *sql.DB, actualDB string, logger *slog.Logger) []*models.DatabaseInfo {
	rows, err := db.QueryContext(ctx, `
		SELECT datname
		FROM   pg_database
		WHERE  datistemplate = false
		ORDER  BY datname
	`)
	if err != nil {
		logger.Warn("pg_database query failed, falling back to current DB only",
			"current_db", actualDB,
			"err", err,
		)
		return []*models.DatabaseInfo{{Name: actualDB}}
	}
	defer rows.Close()

	var infos []*models.DatabaseInfo
	for rows.Next() {
		var name string
		if rows.Scan(&name) == nil {
			infos = append(infos, &models.DatabaseInfo{Name: name})
			logger.Info("pg_database row", "db", name)
		}
	}

	names := make([]string, len(infos))
	for i, di := range infos {
		names[i] = di.Name
	}
	logger.Info("pg_database list", "count", len(infos), "databases", names)

	found := false
	for _, di := range infos {
		if di.Name == actualDB {
			found = true
			break
		}
	}
	if !found {
		logger.Warn("actual_db NOT in pg_database list â€” prepending it",
			"actual_db", actualDB,
			"pg_database_returned", names,
		)
		infos = append([]*models.DatabaseInfo{{Name: actualDB}}, infos...)
	}
	return infos
}

// FetchSchema returns all user schemas with all 9 object categories populated,
// loaded as a few catalog-wide queries (see postgres_catalog_groups.go).
func (d *PostgresDriver) FetchSchema(ctx context.Context, db *sql.DB, showAllSchemas bool, logger *slog.Logger) ([]*models.SchemaNode, error) {
	nodes, err := driver.FetchSchemaViaGroups(ctx, db, d, showAllSchemas, logger)
	if err != nil {
		return nodes, fmt.Errorf("postgres: %w", err)
	}
	return nodes, nil
}

// FetchTablePrimaryKeys returns the primary key columns for a given table.
func (d *PostgresDriver) FetchTablePrimaryKeys(ctx context.Context, db *sql.DB, schema, table string) ([]string, error) {
	query := `
		SELECT a.attname
		FROM   pg_index i
		JOIN   pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
		JOIN   pg_class c ON c.oid = i.indrelid
		JOIN   pg_namespace n ON n.oid = c.relnamespace
		WHERE  i.indisprimary
		AND    c.relname = $1
		AND    n.nspname = $2
	`
	rows, err := db.QueryContext(ctx, query, table, schema)
	if err != nil {
		return nil, fmt.Errorf("postgres: fetch primary keys: %w", err)
	}
	defer rows.Close()

	var pks []string
	for rows.Next() {
		var pk string
		if rows.Scan(&pk) == nil {
			pks = append(pks, pk)
		}
	}
	return pks, nil
}
