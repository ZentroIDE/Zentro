// SPDX-License-Identifier: GPL-3.0-only

package postgres

// The per-schema FetchSchema this driver used before catalog groups. Kept in
// test code only, as the reference TestCatalogGroupsMatchLegacyFetchSchema
// compares the grouped loader against on a real server.

import (
	"context"
	"database/sql"
	"fmt"
	"log/slog"

	"zentro/internal/models"
)

// FetchSchema returns all user schemas with all 9 object categories populated.
func (d *PostgresDriver) legacyFetchSchema(ctx context.Context, db *sql.DB, showAllSchemas bool, logger *slog.Logger) ([]*models.SchemaNode, error) {
	var query string
	if showAllSchemas {
		query = `SELECT nspname FROM pg_catalog.pg_namespace ORDER BY nspname`
	} else {
		query = `
			SELECT nspname FROM pg_catalog.pg_namespace
			WHERE nspname NOT IN ('information_schema','pg_catalog','pg_toast')
			AND nspname NOT LIKE 'pg_%'
			ORDER BY nspname
		`
	}

	schemaRows, err := db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("postgres: list schemas: %w", err)
	}
	defer schemaRows.Close()

	var schemaNames []string
	for schemaRows.Next() {
		var name string
		if schemaRows.Scan(&name) == nil {
			schemaNames = append(schemaNames, name)
		}
	}

	nodes := make([]*models.SchemaNode, 0, len(schemaNames))
	for _, schema := range schemaNames {
		node := models.NewSchemaNode(schema)
		d.legacyPopulateSchema(ctx, db, schema, node, logger)
		nodes = append(nodes, node)
	}
	return nodes, nil
}

// populateSchema fills all object categories for a single schema.
func (d *PostgresDriver) legacyPopulateSchema(ctx context.Context, db *sql.DB, schema string, node *models.SchemaNode, logger *slog.Logger) {
	rows, err := db.QueryContext(ctx, `
		SELECT table_name, table_type
		FROM information_schema.tables
		WHERE table_schema = $1
		  AND table_type IN ('BASE TABLE', 'FOREIGN')
		ORDER BY table_name
	`, schema)
	if err != nil {
		logger.Warn("schema: list tables failed", "schema", schema, "err", err)
	} else {
		for rows.Next() {
			var name, typ string
			if rows.Scan(&name, &typ) == nil {
				if typ == "FOREIGN" {
					node.ForeignTables = append(node.ForeignTables, name)
				} else {
					node.Tables = append(node.Tables, name)
				}
			}
		}
		rows.Close()
	}

	rows, err = db.QueryContext(ctx, `
		SELECT table_name FROM information_schema.views
		WHERE table_schema = $1 ORDER BY table_name
	`, schema)
	if err != nil {
		logger.Warn("schema: list views failed", "schema", schema, "err", err)
	} else {
		for rows.Next() {
			var name string
			if rows.Scan(&name) == nil {
				node.Views = append(node.Views, name)
			}
		}
		rows.Close()
	}

	rows, err = db.QueryContext(ctx, `
		SELECT matviewname FROM pg_matviews
		WHERE schemaname = $1 ORDER BY matviewname
	`, schema)
	if err != nil {
		logger.Warn("schema: list matviews failed", "schema", schema, "err", err)
	} else {
		for rows.Next() {
			var name string
			if rows.Scan(&name) == nil {
				node.MaterializedViews = append(node.MaterializedViews, name)
			}
		}
		rows.Close()
	}

	rows, err = db.QueryContext(ctx, `
		SELECT indexname FROM pg_indexes
		WHERE schemaname = $1 ORDER BY indexname
	`, schema)
	if err != nil {
		logger.Warn("schema: list indexes failed", "schema", schema, "err", err)
	} else {
		for rows.Next() {
			var name string
			if rows.Scan(&name) == nil {
				node.Indexes = append(node.Indexes, name)
			}
		}
		rows.Close()
	}

	rows, err = db.QueryContext(ctx, `
		SELECT p.proname
		FROM pg_proc p
		JOIN pg_namespace n ON n.oid = p.pronamespace
		WHERE n.nspname = $1 AND p.prokind = 'f'
		ORDER BY p.proname
	`, schema)
	if err != nil {
		logger.Warn("schema: list functions failed", "schema", schema, "err", err)
	} else {
		for rows.Next() {
			var name string
			if rows.Scan(&name) == nil {
				node.Functions = append(node.Functions, name)
			}
		}
		rows.Close()
	}

	rows, err = db.QueryContext(ctx, `
		SELECT p.proname
		FROM pg_proc p
		JOIN pg_namespace n ON n.oid = p.pronamespace
		WHERE n.nspname = $1 AND p.prokind = 'p'
		ORDER BY p.proname
	`, schema)
	if err != nil {
		logger.Warn("schema: list procedures failed", "schema", schema, "err", err)
	} else {
		for rows.Next() {
			var name string
			if rows.Scan(&name) == nil {
				node.Procedures = append(node.Procedures, name)
			}
		}
		rows.Close()
	}

	rows, err = db.QueryContext(ctx, `
		SELECT sequence_name FROM information_schema.sequences
		WHERE sequence_schema = $1 ORDER BY sequence_name
	`, schema)
	if err != nil {
		logger.Warn("schema: list sequences failed", "schema", schema, "err", err)
	} else {
		for rows.Next() {
			var name string
			if rows.Scan(&name) == nil {
				node.Sequences = append(node.Sequences, name)
			}
		}
		rows.Close()
	}

	rows, err = db.QueryContext(ctx, `
		SELECT t.typname
		FROM pg_type t
		JOIN pg_namespace n ON n.oid = t.typnamespace
		WHERE n.nspname = $1
		  AND t.typtype IN ('c', 'e')
		  AND (t.typrelid = 0 OR EXISTS (
		      SELECT 1 FROM pg_class c
		      WHERE c.oid = t.typrelid AND c.relkind = 'c'
		  ))
		ORDER BY t.typname
	`, schema)
	if err != nil {
		logger.Warn("schema: list types failed", "schema", schema, "err", err)
	} else {
		for rows.Next() {
			var name string
			if rows.Scan(&name) == nil {
				node.DataTypes = append(node.DataTypes, name)
			}
		}
		rows.Close()
	}

	rows, err = db.QueryContext(ctx, `
		SELECT p.proname
		FROM pg_proc p
		JOIN pg_namespace n ON n.oid = p.pronamespace
		WHERE n.nspname = $1 AND p.prokind = 'a'
		ORDER BY p.proname
	`, schema)
	if err != nil {
		logger.Warn("schema: list aggregates failed", "schema", schema, "err", err)
	} else {
		for rows.Next() {
			var name string
			if rows.Scan(&name) == nil {
				node.AggregateFunctions = append(node.AggregateFunctions, name)
			}
		}
		rows.Close()
	}

	logger.Info("schema populated",
		"schema", schema,
		"tables", len(node.Tables),
		"foreign_tables", len(node.ForeignTables),
		"views", len(node.Views),
		"matviews", len(node.MaterializedViews),
		"indexes", len(node.Indexes),
		"functions", len(node.Functions),
		"procedures", len(node.Procedures),
		"sequences", len(node.Sequences),
		"types", len(node.DataTypes),
		"aggregates", len(node.AggregateFunctions),
		"aggregates", len(node.AggregateFunctions),
	)
}
