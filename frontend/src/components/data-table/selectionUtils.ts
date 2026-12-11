// SPDX-License-Identifier: GPL-3.0-only

import { DisplayRow } from '../../lib/dataEditing';

import { makeCellKey, parseCellKey } from './cells/cellUtils';
import { DataColumnMeta, SelectedCells } from './types';

function getColumnKey(columns: string[], colIdx: number): string | null {
    return columns[colIdx] ?? null;
}

export function getColumnCellKeys(
    displayRows: DisplayRow[],
    columns: string[],
    colIdx: number,
): string[] {
    const columnKey = getColumnKey(columns, colIdx);
    if (!columnKey) return [];
    return displayRows.map(row => makeCellKey(row.key, columnKey));
}

export function addColumnSelection(
    baseSelection: SelectedCells,
    displayRows: DisplayRow[],
    columns: string[],
    columnIndexes: number[],
): SelectedCells {
    const next: SelectedCells = { ...baseSelection };
    columnIndexes.forEach(columnIndex => {
        getColumnCellKeys(displayRows, columns, columnIndex).forEach(cellKey => {
            next[cellKey] = true;
        });
    });
    return next;
}

export function toggleColumnSelection(
    selectedCells: SelectedCells,
    displayRows: DisplayRow[],
    columns: string[],
    colIdx: number,
): SelectedCells {
    const columnCellKeys = getColumnCellKeys(displayRows, columns, colIdx);
    if (columnCellKeys.length === 0) return selectedCells;

    const next = { ...selectedCells };
    const isEntireColumnSelected = columnCellKeys.every(cellKey => next[cellKey]);

    columnCellKeys.forEach(cellKey => {
        if (isEntireColumnSelected) {
            delete next[cellKey];
            return;
        }
        next[cellKey] = true;
    });

    return next;
}

/**
 * Column drag ranges (cell drag-select, header shift/ctrl-select) are driven
 * by each column's fixed data-schema index, but "the columns between two
 * endpoints" has to be resolved in current VISUAL order — otherwise a range
 * spanning two endpoints that have been dragged apart (or together) grabs
 * whatever columns used to sit between them, not what's on screen now.
 */
export function getVisualIndexRange(
    columnOrder: string[],
    dataColumnById: Map<string, DataColumnMeta>,
    startColIdx: number,
    endColIdx: number,
): number[] {
    const visualPositionByColIdx = new Map<number, number>();
    columnOrder.forEach((id, position) => {
        const meta = dataColumnById.get(id);
        if (meta) visualPositionByColIdx.set(meta.index, position);
    });

    const startPos = visualPositionByColIdx.get(startColIdx) ?? startColIdx;
    const endPos = visualPositionByColIdx.get(endColIdx) ?? endColIdx;
    const minPos = Math.min(startPos, endPos);
    const maxPos = Math.max(startPos, endPos);

    const result: number[] = [];
    for (let pos = minPos; pos <= maxPos; pos++) {
        const id = columnOrder[pos];
        const meta = id ? dataColumnById.get(id) : undefined;
        if (meta) result.push(meta.index);
    }
    return result;
}

export function getSelectedColumnIndexesFromCells(
    selectedCells: SelectedCells,
    columns: string[],
): number[] {
    const indexes = new Set<number>();
    Object.keys(selectedCells).forEach(cellKey => {
        const { columnKey } = parseCellKey(cellKey);
        const columnIndex = columns.indexOf(columnKey);
        if (columnIndex >= 0) {
            indexes.add(columnIndex);
        }
    });
    return Array.from(indexes).sort((left, right) => left - right);
}

export type ArrowNavigationKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';
export type NavigationKey = ArrowNavigationKey | 'Home' | 'End' | 'PageUp' | 'PageDown';

/**
 * Next cell for a navigation key, in on-screen order. `rowKeys` and `columns` are the
 * visible rows/columns as displayed (sorted, filtered, reordered, minus hidden columns), so
 * navigation follows what the user sees rather than schema order. Clamps at the edges and
 * starts from the first cell when there is no usable current cell.
 *
 * `ctrl` jumps to the grid edge (Ctrl+Arrow, Ctrl+Home/End). shortcut: Excel jumps to the edge
 * of the data block instead; upgrade if users ask for it. `pageSize` is rows per PageUp/Down.
 */
export function getArrowNavigationTarget(params: {
    key: NavigationKey;
    rowKeys: string[];
    columns: Array<{ columnKey: string; index: number }>;
    current: { rowKey: string; columnKey: string } | null;
    ctrl?: boolean;
    pageSize?: number;
}): { rowKey: string; colIdx: number } | null {
    const { key, rowKeys, columns, current, ctrl = false, pageSize = 1 } = params;
    if (rowKeys.length === 0 || columns.length === 0) return null;

    const currentRow = current ? rowKeys.indexOf(current.rowKey) : -1;
    const currentCol = current
        ? columns.findIndex(column => column.columnKey === current.columnKey)
        : -1;
    if (currentRow < 0 || currentCol < 0) {
        return { rowKey: rowKeys[0], colIdx: columns[0].index };
    }

    let nextRow = currentRow;
    let nextCol = currentCol;
    const lastRow = rowKeys.length - 1;
    const lastCol = columns.length - 1;
    if (key === 'ArrowUp') nextRow = ctrl ? 0 : Math.max(0, currentRow - 1);
    else if (key === 'ArrowDown') nextRow = ctrl ? lastRow : Math.min(lastRow, currentRow + 1);
    else if (key === 'ArrowLeft') nextCol = ctrl ? 0 : Math.max(0, currentCol - 1);
    else if (key === 'ArrowRight') nextCol = ctrl ? lastCol : Math.min(lastCol, currentCol + 1);
    else if (key === 'PageUp') nextRow = Math.max(0, currentRow - pageSize);
    else if (key === 'PageDown') nextRow = Math.min(lastRow, currentRow + pageSize);
    else if (key === 'Home') {
        nextCol = 0;
        if (ctrl) nextRow = 0;
    } else {
        nextCol = lastCol;
        if (ctrl) nextRow = lastRow;
    }

    return { rowKey: rowKeys[nextRow], colIdx: columns[nextCol].index };
}

/**
 * Every cell in the rectangle between `anchor` and `target`, in on-screen order (same
 * `rowKeys`/`columns` contract as `getArrowNavigationTarget`). Null when either corner is not
 * visible.
 */
export function getRectSelection(params: {
    rowKeys: string[];
    /** rowKey → index in `rowKeys`; pass it to skip the linear `indexOf` on hot paths (drag). */
    rowIndexByKey?: Map<string, number>;
    columns: Array<{ columnKey: string }>;
    anchor: { rowKey: string; columnKey: string };
    target: { rowKey: string; columnKey: string };
}): SelectedCells | null {
    const { rowKeys, rowIndexByKey, columns, anchor, target } = params;
    const rowA = rowIndexByKey
        ? (rowIndexByKey.get(anchor.rowKey) ?? -1)
        : rowKeys.indexOf(anchor.rowKey);
    const rowB = rowIndexByKey
        ? (rowIndexByKey.get(target.rowKey) ?? -1)
        : rowKeys.indexOf(target.rowKey);
    const colA = columns.findIndex(column => column.columnKey === anchor.columnKey);
    const colB = columns.findIndex(column => column.columnKey === target.columnKey);
    if (rowA < 0 || rowB < 0 || colA < 0 || colB < 0) return null;

    const next: SelectedCells = {};
    for (let ri = Math.min(rowA, rowB); ri <= Math.max(rowA, rowB); ri++) {
        for (let ci = Math.min(colA, colB); ci <= Math.max(colA, colB); ci++) {
            next[makeCellKey(rowKeys[ri], columns[ci].columnKey)] = true;
        }
    }
    return next;
}

/** Row keys from `fromKey` to `toKey` inclusive, in on-screen order. Null when either is not visible. */
export function getRowRangeKeys(
    rowKeys: string[],
    rowIndexByKey: Map<string, number>,
    fromKey: string,
    toKey: string,
): string[] | null {
    const from = rowIndexByKey.get(fromKey);
    const to = rowIndexByKey.get(toKey);
    if (from === undefined || to === undefined) return null;
    return rowKeys.slice(Math.min(from, to), Math.max(from, to) + 1);
}
