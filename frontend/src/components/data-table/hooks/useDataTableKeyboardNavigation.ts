// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { type Table } from '@tanstack/react-table';

import { DisplayRow } from '../../../lib/dataEditing';
import { parseCellKey } from '../cells/cellUtils';
import { getArrowNavigationTarget, getRectSelection, type NavigationKey } from '../selectionUtils';
import { DataColumnMeta, DataTableMeta } from '../types';

const NAV_KEYS = new Set<string>([
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Home',
    'End',
    'PageUp',
    'PageDown',
]);

/** What a keystroke asks the grid to do, decided without touching grid state. */
export type GridKeyIntent =
    | { kind: 'selectAll' }
    | { kind: 'move'; key: NavigationKey; ctrl: boolean; extend: boolean };

/** Keymap: key chord → intent. Add a chord here, then handle its `kind` below. */
export function resolveGridKeyIntent(
    event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>,
): GridKeyIntent | null {
    if (event.altKey) return null;
    const ctrl = event.ctrlKey || event.metaKey;
    if (ctrl && event.key.toLowerCase() === 'a') return { kind: 'selectAll' };
    if (!NAV_KEYS.has(event.key)) return null;
    // Ctrl+PageUp/PageDown cycles result tabs (useResultKeyboard).
    if (ctrl && (event.key === 'PageUp' || event.key === 'PageDown')) return null;
    return { kind: 'move', key: event.key as NavigationKey, ctrl, extend: event.shiftKey };
}

function isTextEntryTarget(target: EventTarget | null): boolean {
    return (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
            target instanceof HTMLInputElement ||
            target instanceof HTMLTextAreaElement ||
            target instanceof HTMLSelectElement)
    );
}

interface KeyboardNavigationArgs {
    table: Table<DisplayRow>;
    meta: DataTableMeta | undefined;
    dataColumnById: Map<string, DataColumnMeta>;
    parentRef: React.RefObject<HTMLDivElement>;
    rowHeight: number;
    isDone: boolean;
    editingCell: string | null;
}

/** Excel-style cursor keys for the grid: arrows, Home/End, PageUp/Down, Ctrl+A, with Shift to extend. */
export function useDataTableKeyboardNavigation({
    table,
    meta,
    dataColumnById,
    parentRef,
    rowHeight,
    isDone,
    editingCell,
}: KeyboardNavigationArgs) {
    return (event: React.KeyboardEvent<HTMLDivElement>) => {
        const intent = resolveGridKeyIntent(event);
        if (!intent) return;
        // An open cell editor (or any input) owns these keys; they move its caret.
        if (!isDone || !meta || editingCell) return;
        if (isTextEntryTarget(event.target)) return;

        const columns = table
            .getVisibleLeafColumns()
            .map(column => dataColumnById.get(column.id))
            .filter((column): column is DataColumnMeta => column !== undefined);
        const rowKeys = table.getRowModel().rows.map(row => row.original.key);

        if (intent.kind === 'selectAll') {
            if (columns.length === 0 || rowKeys.length === 0) return;
            const cells = getRectSelection({
                rowKeys,
                columns,
                anchor: { rowKey: rowKeys[0], columnKey: columns[0].columnKey },
                target: {
                    rowKey: rowKeys[rowKeys.length - 1],
                    columnKey: columns[columns.length - 1].columnKey,
                },
            });
            if (!cells) return;
            event.preventDefault();
            meta.handleSelectionRange(cells);
            return;
        }

        const target = getArrowNavigationTarget({
            key: intent.key,
            rowKeys,
            columns,
            current: meta.lastSelected ? parseCellKey(meta.lastSelected) : null,
            ctrl: intent.ctrl,
            pageSize: Math.max(
                1,
                Math.floor((parentRef.current?.clientHeight ?? 0) / (rowHeight || 1)) - 1,
            ),
        });
        if (!target) return;

        event.preventDefault();
        const anchorKey = meta.selectionAnchor ?? meta.lastSelected;
        const targetColumn = columns.find(column => column.index === target.colIdx);
        const range =
            intent.extend && anchorKey && targetColumn
                ? getRectSelection({
                      rowKeys,
                      columns,
                      anchor: parseCellKey(anchorKey),
                      target: { rowKey: target.rowKey, columnKey: targetColumn.columnKey },
                  })
                : null;
        if (range) meta.handleSelectionRange(range, target);
        else meta.handleCellNavigate(target.rowKey, target.colIdx);
    };
}
