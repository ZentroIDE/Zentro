// SPDX-License-Identifier: GPL-3.0-only

import React, { useCallback, useEffect, useRef, useState } from 'react';

import { DisplayRow } from '../../../lib/dataEditing';
import {
    CellContextMenuPayload,
    DataColumnMeta,
    DataTableMeta,
    FocusCellRequest,
    SelectedCells,
    SelectedRowKeys,
    VisibleLayout,
} from '../types';
import { makeCellKey, parseCellKey, splitDatetimeEditableValue } from '../cells/cellUtils';
import {
    addColumnSelection,
    getRectSelection,
    getRowRangeKeys,
    getVisualIndexRange,
    toggleColumnSelection,
} from '../selectionUtils';

import { CellEditorState } from './useCellEditorState';

// Header mousedowns call preventDefault (to block text selection), which also stops the browser
// from moving focus into the grid. Without focus, Ctrl+C never reaches the panel's key handler.
function focusGridScroller(event: React.MouseEvent) {
    const scroller = (event.currentTarget as HTMLElement).closest<HTMLElement>(
        '.result-virtual-scroll',
    );
    scroller?.focus({ preventScroll: true });
}

interface UseCellSelectionArgs {
    isDone: boolean;
    columns: string[];
    rows: string[][];
    /** Data-column ids in current VISUAL order — header drag ranges resolve against this. */
    columnOrder: string[];
    dataColumnById: Map<string, DataColumnMeta>;
    selectedCells: SelectedCells;
    onSelectedCellsChange: (cells: SelectedCells) => void;
    selectedRowKeys: SelectedRowKeys;
    onSelectedRowKeysChange: (keys: SelectedRowKeys) => void;
    displayRows: DisplayRow[];
    displayRowsByKey: Map<string, DisplayRow>;
    getVisibleLayout: () => VisibleLayout;
    focusCellRequest?: FocusCellRequest | null;
    onFocusCellRequestHandled?: () => void;
    onCellContextMenu?: (payload: CellContextMenuPayload) => void;
    onRowHeaderContextMenu?: (payload: CellContextMenuPayload) => void;
    blurredColumnIndexes?: DataTableMeta['blurredColumnIndexes'];
    editor: CellEditorState;
}

/** Cursor, anchor and every mouse/keyboard way of changing the selection (cells, columns, rows). */
export function useCellSelection({
    isDone,
    columns,
    rows,
    columnOrder,
    dataColumnById,
    selectedCells,
    onSelectedCellsChange,
    selectedRowKeys,
    onSelectedRowKeysChange,
    displayRows,
    displayRowsByKey,
    getVisibleLayout,
    focusCellRequest,
    onFocusCellRequestHandled,
    onCellContextMenu,
    onRowHeaderContextMenu,
    blurredColumnIndexes,
    editor,
}: UseCellSelectionArgs) {
    const { editingCellRef, setEditingCell, setEditValue, setEditReadonlySuffix } = editor;
    const [lastSelected, setLastSelected] = useState<string | null>(null);
    const [selectionAnchor, setSelectionAnchor] = useState<string | null>(null);
    const [dragStart, setDragStart] = useState<{
        rowKey: string;
        colIdx: number;
        active: boolean;
        initialSelected: SelectedCells;
    } | null>(null);
    const [rowDragStart, setRowDragStart] = useState<{
        rowKey: string;
        active: boolean;
    } | null>(null);
    const [lastSelectedColumnIdx, setLastSelectedColumnIdx] = useState<number | null>(null);
    const [columnDragStart, setColumnDragStart] = useState<{
        anchorColIdx: number;
        active: boolean;
        baseSelection: SelectedCells;
    } | null>(null);

    // A click on another cell while one is being edited is applied once the edit commits.
    const pendingSelectionRef = useRef<{ cellKey: string; rowKey: string; colIdx: number } | null>(
        null,
    );

    /** Move the cursor and restart the range there (anchor = cursor). */
    const moveCursor = useCallback((cellKey: string, colIdx: number) => {
        setLastSelected(cellKey);
        setSelectionAnchor(cellKey);
        setLastSelectedColumnIdx(colIdx);
    }, []);

    useEffect(() => {
        if (!isDone) {
            setEditingCell(null);
            setEditReadonlySuffix('');
            setLastSelected(null);
            setSelectionAnchor(null);
            setDragStart(null);
            setLastSelectedColumnIdx(null);
            setColumnDragStart(null);
        }
    }, [isDone, rows]);

    useEffect(() => {
        const handleMouseUp = () => {
            setDragStart(null);
            setRowDragStart(null);
            setColumnDragStart(null);
        };
        window.addEventListener('mouseup', handleMouseUp);
        return () => window.removeEventListener('mouseup', handleMouseUp);
    }, []);

    const getColumnAnchor = useCallback(
        (fallbackColIdx: number) => {
            if (lastSelectedColumnIdx !== null) return lastSelectedColumnIdx;
            if (!lastSelected) return fallbackColIdx;
            const { columnKey } = parseCellKey(lastSelected);
            const lastColumnIdx = columns.indexOf(columnKey);
            return lastColumnIdx >= 0 ? lastColumnIdx : fallbackColIdx;
        },
        [columns, lastSelected, lastSelectedColumnIdx],
    );

    const setSelectedCellsObj = useCallback(
        (updater: SelectedCells | ((prev: SelectedCells) => SelectedCells)) => {
            const next = typeof updater === 'function' ? updater(selectedCells) : updater;
            onSelectedCellsChange(next);
        },
        [onSelectedCellsChange, selectedCells],
    );

    const setSelectedRowKeysObj = useCallback(
        (updater: SelectedRowKeys | ((prev: SelectedRowKeys) => SelectedRowKeys)) => {
            const next = typeof updater === 'function' ? updater(selectedRowKeys) : updater;
            onSelectedRowKeysChange(next);
        },
        [onSelectedRowKeysChange, selectedRowKeys],
    );

    const focusCell = useCallback(
        (rowKey: string, colIdx: number) => {
            const displayRow = displayRowsByKey.get(rowKey);
            if (!displayRow) return;

            const rawValue = displayRow.values[colIdx] ?? '';
            const { editableValue, suffix } = splitDatetimeEditableValue(rawValue);
            const col = columns[colIdx] ?? `col_${colIdx}`;
            const cellKey = makeCellKey(rowKey, col);

            pendingSelectionRef.current = null;
            onSelectedCellsChange({ [cellKey]: true });
            moveCursor(cellKey, colIdx);
            // Jumping to a blurred cell (search hit, jump-to-row) selects it without editing.
            if (blurredColumnIndexes?.[colIdx]) {
                setEditingCell(null);
                setEditReadonlySuffix('');
                return;
            }
            setEditingCell(cellKey);
            setEditReadonlySuffix(suffix);
            setEditValue(editableValue);
        },
        [blurredColumnIndexes, columns, displayRowsByKey, onSelectedCellsChange],
    );

    useEffect(() => {
        if (!focusCellRequest) return;
        focusCell(focusCellRequest.rowKey, focusCellRequest.colIdx);
        onFocusCellRequestHandled?.();
    }, [focusCell, focusCellRequest, onFocusCellRequestHandled]);

    const handleCellMouseDown = useCallback(
        (event: React.MouseEvent, rowKey: string, colIdx: number) => {
            if (!isDone || event.button !== 0) return;
            const col = columns[colIdx] ?? `col_${colIdx}`;
            const cellKey = makeCellKey(rowKey, col);

            if (editingCellRef.current && editingCellRef.current !== cellKey) {
                pendingSelectionRef.current = { cellKey, rowKey, colIdx };
            } else {
                pendingSelectionRef.current = null;
            }

            const rangeAnchorKey = selectionAnchor ?? lastSelected;
            if (event.shiftKey && rangeAnchorKey) {
                const layout = getVisibleLayout();
                const range = getRectSelection({
                    ...layout,
                    anchor: parseCellKey(rangeAnchorKey),
                    target: { rowKey, columnKey: col },
                });
                if (range) {
                    // Grow from the anchor; only the cursor moves.
                    onSelectedCellsChange(range);
                    setLastSelected(cellKey);
                    setLastSelectedColumnIdx(colIdx);
                    return;
                }
            }

            if (event.ctrlKey || event.metaKey) {
                setSelectedCellsObj(prev => {
                    const next = { ...prev };
                    if (next[cellKey]) delete next[cellKey];
                    else next[cellKey] = true;
                    return next;
                });
            } else {
                onSelectedCellsChange({ [cellKey]: true });
                setDragStart({
                    rowKey,
                    colIdx,
                    active: true,
                    initialSelected: { [cellKey]: true },
                });
            }

            moveCursor(cellKey, colIdx);
        },
        [
            columns,
            getVisibleLayout,
            isDone,
            lastSelected,
            onSelectedCellsChange,
            selectionAnchor,
            setSelectedCellsObj,
        ],
    );

    const handleCellMouseEnter = useCallback(
        (event: React.MouseEvent, rowKey: string, colIdx: number) => {
            if (!dragStart?.active) return;
            // The button-up that ends a drag can land outside the webview
            // (dragged past the window edge, released over OS chrome, focus
            // lost mid-drag) so the global `mouseup` listener below never
            // fires and `dragStart.active` is left stuck `true`. A plain
            // hover afterwards would otherwise re-run this as if still
            // dragging - guard with the live button state instead of only
            // trusting that stale flag.
            if (event.buttons !== 1) {
                setDragStart(null);
                return;
            }

            const rect = getRectSelection({
                ...getVisibleLayout(),
                anchor: {
                    rowKey: dragStart.rowKey,
                    columnKey: columns[dragStart.colIdx] ?? `col_${dragStart.colIdx}`,
                },
                target: { rowKey, columnKey: columns[colIdx] ?? `col_${colIdx}` },
            });
            if (!rect) return;

            setSelectedCellsObj(() => ({ ...dragStart.initialSelected, ...rect }));
            setLastSelected(makeCellKey(rowKey, columns[colIdx] ?? `col_${colIdx}`));
            setLastSelectedColumnIdx(colIdx);
        },
        [columns, dragStart, getVisibleLayout, setSelectedCellsObj],
    );

    const handleCellContextMenu = useCallback(
        (event: React.MouseEvent, rowKey: string, colIdx: number) => {
            if (!isDone || !onCellContextMenu) return;
            event.preventDefault();
            event.stopPropagation();
            const col = columns[colIdx] ?? `col_${colIdx}`;
            const cellKey = makeCellKey(rowKey, col);
            if (!selectedCells[cellKey]) {
                onSelectedCellsChange({ [cellKey]: true });
                setLastSelected(cellKey);
                setLastSelectedColumnIdx(colIdx);
            }
            onCellContextMenu({
                x: event.clientX,
                y: event.clientY,
                rowKey,
                colIdx,
                cellKey,
                target: 'cell',
            });
        },
        [columns, isDone, onCellContextMenu, onSelectedCellsChange, selectedCells],
    );

    const handleCellNavigate = useCallback(
        (rowKey: string, colIdx: number) => {
            if (!isDone) return;
            const col = columns[colIdx] ?? `col_${colIdx}`;
            const cellKey = makeCellKey(rowKey, col);
            pendingSelectionRef.current = null;
            onSelectedRowKeysChange({});
            onSelectedCellsChange({ [cellKey]: true });
            moveCursor(cellKey, colIdx);
        },
        [columns, isDone, onSelectedCellsChange, onSelectedRowKeysChange],
    );

    const handleSelectionRange = useCallback(
        (cells: SelectedCells, cursor?: { rowKey: string; colIdx: number }) => {
            if (!isDone) return;
            pendingSelectionRef.current = null;
            onSelectedRowKeysChange({});
            onSelectedCellsChange(cells);
            if (!cursor) return;
            setLastSelected(
                makeCellKey(cursor.rowKey, columns[cursor.colIdx] ?? `col_${cursor.colIdx}`),
            );
            setLastSelectedColumnIdx(cursor.colIdx);
        },
        [columns, isDone, onSelectedCellsChange, onSelectedRowKeysChange],
    );

    const handleColumnHeaderMouseDown = useCallback(
        (event: React.MouseEvent, colIdx: number) => {
            if (!isDone || event.button !== 0) return;

            event.preventDefault();
            event.stopPropagation();
            focusGridScroller(event);
            pendingSelectionRef.current = null;
            setEditingCell(null);
            setEditReadonlySuffix('');
            onSelectedRowKeysChange({});

            const isAdditiveSelection = event.ctrlKey || event.metaKey;
            const anchorColIdx = event.shiftKey ? getColumnAnchor(colIdx) : colIdx;
            const rangeIndexes = getVisualIndexRange(
                columnOrder,
                dataColumnById,
                anchorColIdx,
                colIdx,
            );

            if (event.shiftKey) {
                onSelectedCellsChange(
                    addColumnSelection(
                        isAdditiveSelection ? selectedCells : {},
                        displayRows,
                        columns,
                        rangeIndexes,
                    ),
                );
            } else if (isAdditiveSelection) {
                onSelectedCellsChange(
                    toggleColumnSelection(selectedCells, displayRows, columns, colIdx),
                );
            } else {
                onSelectedCellsChange(addColumnSelection({}, displayRows, columns, [colIdx]));
            }

            setLastSelectedColumnIdx(colIdx);
            setColumnDragStart({
                anchorColIdx,
                active: true,
                baseSelection: isAdditiveSelection ? selectedCells : {},
            });
        },
        [
            columnOrder,
            columns,
            dataColumnById,
            displayRows,
            getColumnAnchor,
            isDone,
            onSelectedCellsChange,
            onSelectedRowKeysChange,
            selectedCells,
        ],
    );

    const handleColumnHeaderMouseEnter = useCallback(
        (event: React.MouseEvent, colIdx: number) => {
            if (!columnDragStart?.active) return;
            // Same stale-drag guard as handleCellMouseEnter - a mouseup that
            // lands outside the webview never reaches the global listener.
            if (event.buttons !== 1) {
                setColumnDragStart(null);
                return;
            }
            const rangeIndexes = getVisualIndexRange(
                columnOrder,
                dataColumnById,
                columnDragStart.anchorColIdx,
                colIdx,
            );
            onSelectedCellsChange(
                addColumnSelection(
                    columnDragStart.baseSelection,
                    displayRows,
                    columns,
                    rangeIndexes,
                ),
            );
            setLastSelectedColumnIdx(colIdx);
        },
        [columnDragStart, columnOrder, columns, dataColumnById, displayRows, onSelectedCellsChange],
    );

    const handleRowHeaderMouseDown = useCallback(
        (event: React.MouseEvent, rowKey: string) => {
            if (!isDone || event.button !== 0) return;
            event.preventDefault();
            focusGridScroller(event);
            onSelectedCellsChange({});
            setSelectedRowKeysObj(prev => {
                const next = { ...prev };
                if (event.ctrlKey || event.metaKey) {
                    if (next[rowKey]) delete next[rowKey];
                    else next[rowKey] = true;
                } else if (event.shiftKey) {
                    const keys = Object.keys(prev);
                    const lastKey = keys[keys.length - 1];
                    if (lastKey) {
                        const { rowKeys, rowIndexByKey } = getVisibleLayout();
                        const range = getRowRangeKeys(rowKeys, rowIndexByKey, lastKey, rowKey);
                        if (range) {
                            range.forEach(key => {
                                next[key] = true;
                            });
                            return next;
                        }
                    }
                    next[rowKey] = true;
                } else {
                    return { [rowKey]: true };
                }
                return next;
            });
            setRowDragStart({ rowKey, active: true });
        },
        [getVisibleLayout, isDone, onSelectedCellsChange, setSelectedRowKeysObj],
    );

    const applyRowDragRange = useCallback(
        (dragStartRowKey: string, rowKey: string) => {
            const { rowKeys, rowIndexByKey } = getVisibleLayout();
            const range = getRowRangeKeys(rowKeys, rowIndexByKey, dragStartRowKey, rowKey);
            if (!range) return;
            const next: SelectedRowKeys = {};
            range.forEach(key => {
                next[key] = true;
            });
            onSelectedRowKeysChange(next);
        },
        [getVisibleLayout, onSelectedRowKeysChange],
    );

    const handleRowHeaderMouseEnter = useCallback(
        (event: React.MouseEvent, rowKey: string) => {
            if (!rowDragStart?.active) return;
            // Same stale-drag guard as handleCellMouseEnter - a mouseup that
            // lands outside the webview never reaches the global listener.
            if (event.buttons !== 1) {
                setRowDragStart(null);
                return;
            }
            applyRowDragRange(rowDragStart.rowKey, rowKey);
        },
        [applyRowDragRange, rowDragStart],
    );

    // Per-row `mouseenter` can be missed during a fast real drag (event
    // coalescing), which left the range stuck on just the row the drag
    // started on while the plain `:hover` tint kept sweeping under the
    // cursor - looking selected without being selected. Tracking the drag
    // via a global `mousemove` + `elementFromPoint` sidesteps that: it
    // doesn't depend on the pointer having crossed each row's own element.
    useEffect(() => {
        if (!rowDragStart?.active) return;
        const handleMouseMove = (event: MouseEvent) => {
            if (event.buttons !== 1) {
                setRowDragStart(null);
                return;
            }
            const target = document
                .elementFromPoint(event.clientX, event.clientY)
                ?.closest<HTMLElement>('[data-rt-row]');
            const rowKey = target?.dataset.rowKey;
            if (!rowKey) return;
            applyRowDragRange(rowDragStart.rowKey, rowKey);
        };
        window.addEventListener('mousemove', handleMouseMove);
        return () => window.removeEventListener('mousemove', handleMouseMove);
    }, [applyRowDragRange, rowDragStart]);

    const handleRowHeaderClick = useCallback(
        (event: React.MouseEvent, rowKey: string) => {
            if (!isDone) return;
            event.preventDefault();
            event.stopPropagation();
            onSelectedCellsChange({});
            setSelectedRowKeysObj(prev => {
                const next = { ...prev };
                if (event.shiftKey || event.ctrlKey || event.metaKey) {
                    if (next[rowKey]) delete next[rowKey];
                    else next[rowKey] = true;
                } else {
                    const keys = Object.keys(next);
                    if (keys.length === 1 && next[rowKey]) return {};
                    return { [rowKey]: true };
                }
                return next;
            });
        },
        [isDone, onSelectedCellsChange, setSelectedRowKeysObj],
    );

    const handleRowHeaderContextMenu = useCallback(
        (event: React.MouseEvent, rowKey: string) => {
            if (!isDone || !onRowHeaderContextMenu) return;
            event.preventDefault();
            event.stopPropagation();
            setSelectedRowKeysObj(prev => (prev[rowKey] ? prev : { ...prev, [rowKey]: true }));
            onSelectedCellsChange({});
            onRowHeaderContextMenu({
                x: event.clientX,
                y: event.clientY,
                rowKey,
                colIdx: 0,
                target: 'row-header',
            });
        },
        [isDone, onRowHeaderContextMenu, onSelectedCellsChange, setSelectedRowKeysObj],
    );

    return {
        lastSelected,
        selectionAnchor,
        pendingSelectionRef,
        moveCursor,
        handleCellMouseDown,
        handleCellMouseEnter,
        handleCellContextMenu,
        handleCellNavigate,
        handleSelectionRange,
        handleColumnHeaderMouseDown,
        handleColumnHeaderMouseEnter,
        handleRowHeaderMouseDown,
        handleRowHeaderMouseEnter,
        handleRowHeaderClick,
        handleRowHeaderContextMenu,
    };
}

export type CellSelection = ReturnType<typeof useCellSelection>;
