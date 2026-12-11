// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import type { models } from '../../../wailsjs/go/models';
import { buildReferencedRowFilter, groupOutgoingForeignKeys } from './fkNavigation';

const rel = (over: Partial<models.TableRelationship>): models.TableRelationship =>
    ({
        ConstraintName: 'fk_orders_user',
        SourceSchema: 'public',
        SourceTable: 'orders',
        SourceColumn: 'user_id',
        TargetSchema: 'public',
        TargetTable: 'users',
        TargetColumn: 'id',
        ...over,
    }) as models.TableRelationship;

describe('groupOutgoingForeignKeys', () => {
    it('keeps only keys that start at the table and indexes them by source column', () => {
        const map = groupOutgoingForeignKeys(
            [
                rel({}),
                rel({ SourceTable: 'items', ConstraintName: 'fk_items_order' }), // other table
                rel({ SourceTable: 'users', TargetTable: 'orders' }), // incoming to orders? no: starts at users
            ],
            'public',
            'orders',
        );

        expect([...map.keys()]).toEqual(['user_id']);
        expect(map.get('user_id')?.targetTable).toBe('users');
    });

    it('groups a composite key under each of its columns', () => {
        const map = groupOutgoingForeignKeys(
            [
                rel({ ConstraintName: 'fk_comp', SourceColumn: 'a', TargetColumn: 'x' }),
                rel({ ConstraintName: 'fk_comp', SourceColumn: 'b', TargetColumn: 'y' }),
            ],
            'public',
            'orders',
        );

        expect(map.get('a')).toBe(map.get('b'));
        expect(map.get('a')?.pairs).toEqual([
            { source: 'a', target: 'x' },
            { source: 'b', target: 'y' },
        ]);
    });
});

describe('buildReferencedRowFilter', () => {
    const fk = groupOutgoingForeignKeys([rel({})], 'public', 'orders').get('user_id')!;

    it('builds an equality filter on the target column', () => {
        const result = buildReferencedRowFilter(
            fk,
            ['id', 'user_id'],
            ['10', '7'],
            undefined,
            'postgres',
        );

        expect(result).toEqual({ ok: true, filter: '"id" = \'7\'' });
    });

    it('refuses a NULL key with a reason', () => {
        const result = buildReferencedRowFilter(
            fk,
            ['id', 'user_id'],
            ['10', null],
            undefined,
            'postgres',
        );

        expect(result).toEqual({ ok: false, reason: 'user_id is NULL, so it points at no row.' });
    });

    it('joins composite keys with AND', () => {
        const composite = groupOutgoingForeignKeys(
            [
                rel({ ConstraintName: 'fk_comp', SourceColumn: 'a', TargetColumn: 'x' }),
                rel({ ConstraintName: 'fk_comp', SourceColumn: 'b', TargetColumn: 'y' }),
            ],
            'public',
            'orders',
        ).get('a')!;

        const result = buildReferencedRowFilter(
            composite,
            ['a', 'b'],
            ['1', '2'],
            undefined,
            'postgres',
        );

        expect(result.ok && result.filter).toBe('"x" = \'1\' AND "y" = \'2\'');
    });
});
