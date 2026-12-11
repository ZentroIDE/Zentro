// SPDX-License-Identifier: GPL-3.0-only

import { beforeEach, describe, expect, it } from 'vitest';
import { useSchemaStore, type SchemaNode } from './schemaStore';

const KEY = 'p:db';
const node = (over: Partial<SchemaNode>): SchemaNode => ({
    Name: 'dbo',
    Tables: [],
    Views: [],
    ...over,
});

describe('schemaStore progressive load', () => {
    beforeEach(() => useSchemaStore.getState().resetAll());

    it('fills a category into the partial tree without exposing a complete tree', () => {
        const s = useSchemaStore.getState();
        s.applySkeleton('p', 'db', 1, ['dbo'], ['tables', 'functions']);
        s.mergeCategory('p', 'db', 1, ['tables'], [node({ Tables: ['a'], NoAccess: ['a'] })]);

        const state = useSchemaStore.getState();
        expect(state.trees[KEY]).toBeUndefined();
        expect(state.partialTrees[KEY][0].Tables).toEqual(['a']);
        expect(state.partialTrees[KEY][0].NoAccess).toEqual(['a']);
        expect(state.loadProgress[KEY].status).toEqual({ tables: 'ready', functions: 'loading' });
    });

    it('drops category events of a superseded load', () => {
        const s = useSchemaStore.getState();
        s.applySkeleton('p', 'db', 2, ['dbo'], ['tables']);
        s.mergeCategory('p', 'db', 1, ['tables'], [node({ Tables: ['stale'] })]);
        s.markCategoryError('p', 'db', 1, ['tables']);

        const state = useSchemaStore.getState();
        expect(state.partialTrees[KEY][0].Tables).toEqual([]);
        expect(state.loadProgress[KEY].status.tables).toBe('loading');
    });

    it('marks only the failed category as error', () => {
        const s = useSchemaStore.getState();
        s.applySkeleton('p', 'db', 1, ['dbo'], ['tables', 'functions']);
        s.markCategoryError('p', 'db', 1, ['functions']);

        expect(useSchemaStore.getState().loadProgress[KEY].status).toEqual({
            tables: 'loading',
            functions: 'error',
        });
    });

    it('setTree replaces the partial tree; a load that ends without a tree discards it', () => {
        const s = useSchemaStore.getState();
        s.applySkeleton('p', 'db', 1, ['dbo'], ['tables']);
        s.setTree('p', 'db', [node({ Tables: ['a'] })]);
        expect(useSchemaStore.getState().partialTrees[KEY]).toBeUndefined();
        expect(useSchemaStore.getState().loadProgress[KEY]).toBeUndefined();

        s.applySkeleton('p', 'db', 2, ['dbo'], ['tables']);
        s.setLoading('p', 'db', false);
        expect(useSchemaStore.getState().partialTrees[KEY]).toBeUndefined();
    });
});
