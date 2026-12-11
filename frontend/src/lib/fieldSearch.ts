// SPDX-License-Identifier: GPL-3.0-only

import type { models } from '../../wailsjs/go/models';
import { fuzzyScore } from './contextSearchTemplates';

export interface FieldMatchRow {
    schema: string;
    table: string;
    /** Only the columns that matched the query, in table order. */
    columns: models.ColumnRef[];
    /** Best column score in the table; rows are ranked by it. */
    score: number;
}

export const FIELD_SEARCH_LIMIT = 200;

/**
 * Finds tables that have a column matching `query`, grouped per table and
 * ranked by the best-matching column. An empty query returns nothing: unlike
 * object search there is no useful "list everything" view of every column.
 */
export function matchFields(
    columns: models.ColumnRef[],
    query: string,
    limit = FIELD_SEARCH_LIMIT,
): FieldMatchRow[] {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];

    const byTable = new Map<string, FieldMatchRow>();
    for (const column of columns) {
        const score = fuzzyScore(needle, column.Column.toLowerCase());
        if (score <= 0) continue;

        const key = `${column.Schema}.${column.Table}`;
        let row = byTable.get(key);
        if (!row) {
            row = { schema: column.Schema, table: column.Table, columns: [], score: 0 };
            byTable.set(key, row);
        }
        row.columns.push(column);
        row.score = Math.max(row.score, score);
    }

    return [...byTable.values()]
        .sort((a, b) => b.score - a.score || a.table.localeCompare(b.table))
        .slice(0, limit);
}
