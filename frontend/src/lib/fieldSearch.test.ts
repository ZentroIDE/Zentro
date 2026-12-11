// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';

import type { models } from '../../wailsjs/go/models';
import { matchFields } from './fieldSearch';

const col = (Schema: string, Table: string, Column: string): models.ColumnRef => ({
    Schema,
    Table,
    Column,
    DataType: 'int',
    IsPrimaryKey: false,
});

const COLUMNS = [
    col('public', 'orders', 'id'),
    col('public', 'orders', 'user_id'),
    col('public', 'orders', 'total'),
    col('public', 'users', 'id'),
    col('public', 'users', 'email'),
    col('audit', 'logs', 'actor_user_id'),
];

describe('matchFields', () => {
    it('returns nothing for an empty or blank query', () => {
        expect(matchFields(COLUMNS, '')).toEqual([]);
        expect(matchFields(COLUMNS, '   ')).toEqual([]);
    });

    it('groups matching columns under their table, keeping only the matches', () => {
        const rows = matchFields(COLUMNS, 'user_id');
        const orders = rows.find(row => row.table === 'orders');
        expect(orders?.columns.map(c => c.Column)).toEqual(['user_id']);
    });

    it('is case-insensitive', () => {
        expect(matchFields(COLUMNS, 'EMAIL').map(row => row.table)).toEqual(['users']);
    });

    it('ranks an earlier substring match above a later one', () => {
        const rows = matchFields(COLUMNS, 'user_id');
        expect(rows.map(row => `${row.schema}.${row.table}`)).toEqual([
            'public.orders',
            'audit.logs',
        ]);
    });

    it('keeps same-named tables in different schemas apart', () => {
        const rows = matchFields([col('a', 't', 'name'), col('b', 't', 'name')], 'name');
        expect(rows.map(row => row.schema).sort()).toEqual(['a', 'b']);
    });

    it('respects the limit', () => {
        expect(matchFields(COLUMNS, 'id', 1)).toHaveLength(1);
    });
});
