// SPDX-License-Identifier: GPL-3.0-only

import type { models } from '../../../wailsjs/go/models';
import { toSqlLiteral } from '../dataEditing';
import { quoteIdent } from '../driverCapabilities';

export interface OutgoingForeignKey {
    constraintName: string;
    targetSchema: string;
    targetTable: string;
    /** One entry per column of the key, in the order the database reports them. */
    pairs: Array<{ source: string; target: string }>;
}

/**
 * The foreign keys that start at `schema.table`, indexed by every source column they use.
 * A composite key is registered under each of its columns so any of them can start a jump.
 */
export function groupOutgoingForeignKeys(
    relationships: readonly models.TableRelationship[],
    schema: string,
    table: string,
): Map<string, OutgoingForeignKey> {
    const byConstraint = new Map<string, OutgoingForeignKey>();
    for (const relationship of relationships) {
        if (relationship.SourceTable !== table) continue;
        if (schema && relationship.SourceSchema && relationship.SourceSchema !== schema) continue;

        const key = `${relationship.SourceSchema}.${relationship.ConstraintName}`;
        const existing = byConstraint.get(key) ?? {
            constraintName: relationship.ConstraintName,
            targetSchema: relationship.TargetSchema,
            targetTable: relationship.TargetTable,
            pairs: [],
        };
        existing.pairs.push({
            source: relationship.SourceColumn,
            target: relationship.TargetColumn,
        });
        byConstraint.set(key, existing);
    }

    const byColumn = new Map<string, OutgoingForeignKey>();
    for (const foreignKey of byConstraint.values()) {
        for (const pair of foreignKey.pairs) {
            if (!byColumn.has(pair.source)) byColumn.set(pair.source, foreignKey);
        }
    }
    return byColumn;
}

/** "schema.table (constraint)", the label shown on the jump link. */
export function describeForeignKey(foreignKey: OutgoingForeignKey | undefined): string | undefined {
    if (!foreignKey) return undefined;
    const target = foreignKey.targetSchema
        ? `${foreignKey.targetSchema}.${foreignKey.targetTable}`
        : foreignKey.targetTable;
    return `${target} (${foreignKey.constraintName})`;
}

export type ReferencedRowFilter = { ok: true; filter: string } | { ok: false; reason: string };

/**
 * The WHERE expression that selects the row a foreign key points at, built from this row's
 * values. Fails (with a reason for the user) when a key column is missing or NULL.
 */
export function buildReferencedRowFilter(
    foreignKey: OutgoingForeignKey,
    columns: readonly string[],
    row: ReadonlyArray<string | null | undefined>,
    columnDefs: ReadonlyArray<models.ColumnDef | undefined> | undefined,
    driver: string | undefined,
): ReferencedRowFilter {
    const conditions: string[] = [];
    for (const pair of foreignKey.pairs) {
        const index = columns.indexOf(pair.source);
        if (index < 0) {
            return { ok: false, reason: `Column ${pair.source} is not in this result.` };
        }
        const value = row[index];
        if (value === null || value === undefined) {
            return { ok: false, reason: `${pair.source} is NULL, so it points at no row.` };
        }
        conditions.push(
            `${quoteIdent(pair.target, driver)} = ${toSqlLiteral(value, columnDefs?.[index], driver)}`,
        );
    }
    return { ok: true, filter: conditions.join(' AND ') };
}
