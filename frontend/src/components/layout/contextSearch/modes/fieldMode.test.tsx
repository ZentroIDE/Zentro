// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { models } from '../../../../../wailsjs/go/models';
import { Command } from '../../../ui';
import { fieldMode } from './fieldMode';

const loadSpy = vi.fn().mockResolvedValue(undefined);
const runItemActionSpy = vi.fn();

const TREE = [{ Name: 'public', Tables: ['orders', 'users'], Views: ['user_emails'] }];

const col = (Table: string, Column: string): models.ColumnRef => ({
    Schema: 'public',
    Table,
    Column,
    DataType: 'int',
    IsPrimaryKey: false,
});

let mockIndex: { columns: models.ColumnRef[] } | undefined;
let mockTree: typeof TREE | undefined;

const pick =
    (state: Record<string, unknown>) => (selector?: (s: Record<string, unknown>) => unknown) =>
        selector ? selector(state) : state;

vi.mock('../../../../stores/connectionStore', () => ({
    useConnectionStore: (selector?: (s: Record<string, unknown>) => unknown) =>
        pick({
            isConnected: true,
            activeProfile: { id: 'conn-1', name: 'local', db_name: 'app', driver: 'postgres' },
        })(selector),
}));
vi.mock('../../../../stores/editorStore', () => ({
    useEditorStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({ addTab: vi.fn() }),
}));
vi.mock('../../../../stores/environmentStore', () => ({
    useEnvironmentStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({ activeEnvironmentKey: null }),
}));
vi.mock('../../../../stores/schemaStore', () => ({
    useSchemaStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({ trees: mockTree ? { 'local:app': mockTree } : {} }),
}));
vi.mock('../../../../stores/fieldIndexStore', () => ({
    useFieldIndexStore: (selector: (s: Record<string, unknown>) => unknown) =>
        selector({
            load: loadSpy,
            entries: mockIndex ? { 'conn-1:app': mockIndex } : {},
        }),
}));
vi.mock('../useContextSearchMenuActions', () => ({
    useContextSearchMenuActions: () => ({ runItemAction: runItemActionSpy }),
}));
vi.mock('../../Toast', () => ({
    useToast: () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }),
}));

const renderResults = (query: string) =>
    render(
        <Command shouldFilter={false}>
            <fieldMode.Results query={query} onClose={vi.fn()} />
        </Command>,
    );

describe('fieldMode', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockTree = TREE;
        mockIndex = {
            columns: [
                col('orders', 'id'),
                col('orders', 'user_id'),
                col('users', 'id'),
                col('user_emails', 'user_id'),
            ],
        };
    });

    it('asks the index store to load every schema of the active database', () => {
        renderResults('user_id');
        expect(loadSpy).toHaveBeenCalledWith('conn-1', 'app', TREE);
    });

    it('lists the tables that have a matching field and opens one on select', () => {
        renderResults('user_id');

        expect(screen.getByText('orders')).toBeInTheDocument();
        expect(screen.getByText('user_emails')).toBeInTheDocument();
        expect(screen.queryByText('users')).not.toBeInTheDocument();

        fireEvent.click(screen.getByText('orders'));
        expect(runItemActionSpy).toHaveBeenCalledWith(
            expect.objectContaining({ kind: 'table', schema: 'public', name: 'orders' }),
            'browse',
        );
    });

    it('opens a view as a view, not a table', () => {
        renderResults('user_id');
        fireEvent.click(screen.getByText('user_emails'));
        expect(runItemActionSpy).toHaveBeenCalledWith(
            expect.objectContaining({ kind: 'view', name: 'user_emails' }),
            'browse',
        );
    });

    it('prompts for a field name when the query is empty', () => {
        renderResults('');
        expect(screen.getByText(/Type a field name/)).toBeInTheDocument();
    });

    it('says so while the index has not arrived', () => {
        mockIndex = undefined;
        renderResults('id');
        expect(screen.getByText('Indexing columns...')).toBeInTheDocument();
    });

    it('reports when nothing matches', () => {
        renderResults('zzz');
        expect(screen.getByText(/No table has a field matching "zzz"/)).toBeInTheDocument();
    });
});
