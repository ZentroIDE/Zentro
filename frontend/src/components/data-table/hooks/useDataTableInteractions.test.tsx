// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DisplayRow } from '../../../lib/dataEditing';
import { makeCellKey, makeDataColumnId } from '../cells/cellUtils';
import { DataColumnMeta, VisibleLayout } from '../types';

import { useDataTableInteractions } from './useDataTableInteractions';

const columns = ['a', 'b', 'c'];
const displayRows: DisplayRow[] = [
    { key: 'p:0', values: ['a0', 'b0', 'c0'], kind: 'persisted' },
    { key: 'p:1', values: ['a1', 'b1', 'c1'], kind: 'persisted' },
];
const dataColumns: DataColumnMeta[] = columns.map((name, index) => ({
    id: makeDataColumnId(name, index),
    index,
    name,
    columnKey: name,
}));
const layout: VisibleLayout = {
    rowKeys: displayRows.map(row => row.key),
    rowIndexByKey: new Map(displayRows.map((row, index) => [row.key, index])),
    columns: dataColumns,
};
const click = (extra: Partial<React.MouseEvent> = {}) =>
    ({ button: 0, shiftKey: false, ctrlKey: false, metaKey: false, ...extra }) as React.MouseEvent;

function setup(overrides: Partial<Parameters<typeof useDataTableInteractions>[0]> = {}) {
    const onSelectedCellsChange = vi.fn();
    const initial: Parameters<typeof useDataTableInteractions>[0] = {
        isDone: true,
        columns,
        rows: displayRows.map(row => row.values as string[]),
        columnOrder: dataColumns.map(column => column.id),
        dataColumnById: new Map(dataColumns.map(column => [column.id, column])),
        selectedCells: {},
        onSelectedCellsChange,
        selectedRowKeys: {},
        onSelectedRowKeysChange: vi.fn(),
        editedCells: {},
        deletedRowKeys: {},
        draftRows: [],
        displayRows,
        displayRowsByKey: new Map(displayRows.map(row => [row.key, row])),
        getVisibleLayout: () => layout,
        isEditable: true,
        ...overrides,
    };
    const hook = renderHook(props => useDataTableInteractions(props), { initialProps: initial });
    return { ...hook, onSelectedCellsChange, initial };
}

describe('useDataTableInteractions', () => {
    it('applies a click made while another cell is being edited once the edit commits', async () => {
        const { result, onSelectedCellsChange } = setup();
        const meta = () => result.current.tableMeta;

        act(() => meta().handleCellDoubleClick('p:0', 0, 'a0'));
        expect(result.current.editingCell).toBe(makeCellKey('p:0', 'a'));

        act(() => meta().handleCellMouseDown(click(), 'p:1', 2));
        expect(result.current.editingCell).toBe(makeCellKey('p:0', 'a')); // still editing

        await act(() => result.current.commitEdit());
        expect(result.current.editingCell).toBeNull();
        expect(onSelectedCellsChange).toHaveBeenLastCalledWith({ [makeCellKey('p:1', 'c')]: true });
        expect(meta().lastSelected).toBe(makeCellKey('p:1', 'c'));
    });

    it('moves the editor to the next column on Tab, skipping blurred ones', async () => {
        const { result } = setup({ blurredColumnIndexes: { 1: true } });

        act(() => result.current.tableMeta.handleCellDoubleClick('p:0', 0, 'a0'));
        await act(() => result.current.commitEdit({ nextDirection: 1 }));

        expect(result.current.editingCell).toBe(makeCellKey('p:0', 'c'));
    });

    it('closes the editor and forgets the cursor when the result stops being done', () => {
        const { result, rerender, initial } = setup();

        act(() => result.current.tableMeta.handleCellDoubleClick('p:0', 1, 'b0'));
        expect(result.current.tableMeta.lastSelected).toBe(makeCellKey('p:0', 'b'));

        rerender({ ...initial, isDone: false });

        expect(result.current.editingCell).toBeNull();
        expect(result.current.tableMeta.lastSelected).toBeNull();
        expect(result.current.tableMeta.selectionAnchor).toBeNull();
    });

    it('keeps the anchor fixed while shift+click moves the cursor', () => {
        const { result, onSelectedCellsChange } = setup();

        act(() => result.current.tableMeta.handleCellMouseDown(click(), 'p:0', 0));
        act(() =>
            result.current.tableMeta.handleCellMouseDown(click({ shiftKey: true }), 'p:1', 1),
        );

        expect(result.current.tableMeta.selectionAnchor).toBe(makeCellKey('p:0', 'a'));
        expect(result.current.tableMeta.lastSelected).toBe(makeCellKey('p:1', 'b'));
        expect(onSelectedCellsChange).toHaveBeenLastCalledWith({
            [makeCellKey('p:0', 'a')]: true,
            [makeCellKey('p:0', 'b')]: true,
            [makeCellKey('p:1', 'a')]: true,
            [makeCellKey('p:1', 'b')]: true,
        });
    });
});
