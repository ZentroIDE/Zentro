// SPDX-License-Identifier: GPL-3.0-only

import React, { useCallback, useMemo, useRef } from 'react';

import { DisplayRow, DraftRow } from '../../../lib/dataEditing';
import { emitCommand } from '../../../lib/commandBus';
import { DOM_EVENT } from '../../../lib/constants';

import {
    CellContextMenuPayload,
    CellEditPayload,
    DataColumnMeta,
    DataTableMeta,
    DeletedRowKeys,
    EditedCells,
    FocusCellRequest,
    RevertPayload,
    RowDeletePayload,
    RowKey,
    SelectedCells,
    SelectedRowKeys,
    VisibleLayout,
} from '../types';

import { useCellEditing } from './useCellEditing';
import { useCellEditorState } from './useCellEditorState';
import { useCellSelection } from './useCellSelection';
import { useRowRevert } from './useRowRevert';

interface UseDataTableInteractionsArgs {
    saveCommandId?: string;
    isDone: boolean;
    columns: string[];
    rows: string[][];
    /** Data-column ids in current VISUAL order — drag-range selection has to
     *  resolve "columns between two endpoints" against this, not against the
     *  fixed schema order `columns` is in, or a reorder desyncs the range. */
    columnOrder: string[];
    dataColumnById: Map<string, DataColumnMeta>;
    selectedCells: SelectedCells;
    onSelectedCellsChange: (cells: SelectedCells) => void;
    selectedRowKeys: SelectedRowKeys;
    onSelectedRowKeysChange: (keys: SelectedRowKeys) => void;
    editedCells: EditedCells;
    deletedRowKeys: DeletedRowKeys;
    draftRows: DraftRow[];
    displayRows: DisplayRow[];
    displayRowsByKey: Map<string, DisplayRow>;
    /** The rows/columns as displayed. Range selection runs in this space, not in `displayRows`
     *  order, which ignores the quick filter and hidden columns. */
    getVisibleLayout: () => VisibleLayout;
    isEditable: boolean;
    focusCellRequest?: FocusCellRequest | null;
    onFocusCellRequestHandled?: () => void;
    onRemoveDraftRows?: (draftIds: string[]) => void;
    onCellContextMenu?: (payload: CellContextMenuPayload) => void;
    onRowHeaderContextMenu?: (payload: CellContextMenuPayload) => void;
    onReadOnlyEditAttempt?: () => void;
    /** Columns whose values are blurred. Their cells cannot be opened for editing. */
    blurredColumnIndexes?: DataTableMeta['blurredColumnIndexes'];
    onBlurredEditAttempt?: () => void;
    onCellEdit?: (payload: CellEditPayload) => void;
    onRowDelete?: (payload: RowDeletePayload) => void;
    onRevert?: (payload: RevertPayload) => void;
    onDraftRowsChange?: (draftRows: DraftRow[]) => void;
    onEditedCellsChange?: (editedCells: EditedCells) => void;
    onDeletedRowKeysChange?: (deletedRowKeys: DeletedRowKeys) => void;
}

export interface DataTableInteractions {
    editingCell: string | null;
    editValue: string;
    setEditValue: React.Dispatch<React.SetStateAction<string>>;
    setEditingCell: React.Dispatch<React.SetStateAction<string | null>>;
    commitEdit: (options?: { nextDirection?: 1 | -1 }) => Promise<void>;
    emitSaveShortcut: () => void;
    handleRevertRow: (rowKey: RowKey) => void;
    tableMeta: DataTableMeta;
}

/** A function whose identity never changes and that always calls the latest `fn`. */
function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
    const ref = useRef(fn);
    ref.current = fn;
    return useCallback((...args: A) => ref.current(...args), []);
}

/**
 * Composes the grid's interaction hooks and exposes them to cells as one stable `tableMeta`:
 * `useCellEditorState` (open editor) <- `useCellSelection` (cursor, ranges) and `useRowRevert`
 * (dirty rows) <- `useCellEditing` (open / commit a cell).
 */
export function useDataTableInteractions({
    saveCommandId,
    isDone,
    columns,
    rows,
    columnOrder,
    dataColumnById,
    selectedCells,
    onSelectedCellsChange,
    selectedRowKeys,
    onSelectedRowKeysChange,
    editedCells,
    deletedRowKeys,
    draftRows,
    displayRows,
    displayRowsByKey,
    getVisibleLayout,
    isEditable,
    focusCellRequest,
    onFocusCellRequestHandled,
    onRemoveDraftRows,
    onCellContextMenu,
    onRowHeaderContextMenu,
    onReadOnlyEditAttempt,
    blurredColumnIndexes,
    onBlurredEditAttempt,
    onCellEdit,
    onRevert,
    onDraftRowsChange,
    onEditedCellsChange,
    onDeletedRowKeysChange,
}: UseDataTableInteractionsArgs): DataTableInteractions {
    const editor = useCellEditorState({ columns, blurredColumnIndexes });
    const selection = useCellSelection({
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
    });
    const revert = useRowRevert({
        displayRowsByKey,
        selectedCells,
        selectedRowKeys,
        editedCells,
        deletedRowKeys,
        onRevert,
        onRemoveDraftRows,
        onEditedCellsChange,
        onDeletedRowKeysChange,
    });
    const { commitEdit, handleCellDoubleClick } = useCellEditing({
        isDone,
        isEditable,
        columns,
        draftRows,
        displayRows,
        displayRowsByKey,
        editedCells,
        blurredColumnIndexes,
        onSelectedCellsChange,
        onReadOnlyEditAttempt,
        onBlurredEditAttempt,
        onCellEdit,
        onDraftRowsChange,
        onEditedCellsChange,
        editor,
        selection,
        revert,
    });

    const { editingCell, editValue, editReadonlySuffix, setEditValue, setEditingCell } = editor;
    const {
        lastSelected,
        selectionAnchor,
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
    } = selection;
    const { handleRevertRow } = revert;

    const emitSaveShortcut = useCallback(() => {
        if (saveCommandId) emitCommand(DOM_EVENT.SAVE_TAB_ACTION, saveCommandId);
    }, [saveCommandId]);

    // Stable identities: the handlers above change on every selection/drag update, and
    // each memoized cell holds them, so passing them raw re-rendered every visible cell
    // per click (twice: mousedown, then mouseup clearing the drag).
    const stableCellMouseDown = useStableCallback(handleCellMouseDown);
    const stableCellMouseEnter = useStableCallback(handleCellMouseEnter);
    const stableCellDoubleClick = useStableCallback(handleCellDoubleClick);
    const stableCellContextMenu = useStableCallback(handleCellContextMenu);
    const stableCellNavigate = useStableCallback(handleCellNavigate);
    const stableSelectionRange = useStableCallback(handleSelectionRange);
    const stableColumnHeaderMouseDown = useStableCallback(handleColumnHeaderMouseDown);
    const stableColumnHeaderMouseEnter = useStableCallback(handleColumnHeaderMouseEnter);
    const stableRowHeaderMouseDown = useStableCallback(handleRowHeaderMouseDown);
    const stableRowHeaderMouseEnter = useStableCallback(handleRowHeaderMouseEnter);
    const stableRowHeaderClick = useStableCallback(handleRowHeaderClick);
    const stableRowHeaderContextMenu = useStableCallback(handleRowHeaderContextMenu);
    const stableRevertRow = useStableCallback(handleRevertRow);

    const tableMeta = useMemo<DataTableMeta>(
        () => ({
            selectedCells,
            lastSelected,
            selectedRowKeys,
            editedCells,
            editingCell,
            editValue,
            editReadonlySuffix,
            handleCellMouseDown: stableCellMouseDown,
            handleCellMouseEnter: stableCellMouseEnter,
            handleCellDoubleClick: stableCellDoubleClick,
            handleCellContextMenu: stableCellContextMenu,
            handleCellNavigate: stableCellNavigate,
            handleSelectionRange: stableSelectionRange,
            selectionAnchor,
            handleColumnHeaderMouseDown: stableColumnHeaderMouseDown,
            handleColumnHeaderMouseEnter: stableColumnHeaderMouseEnter,
            handleRowHeaderMouseDown: stableRowHeaderMouseDown,
            handleRowHeaderMouseEnter: stableRowHeaderMouseEnter,
            handleRowHeaderClick: stableRowHeaderClick,
            handleRowHeaderContextMenu: stableRowHeaderContextMenu,
            setEditValue,
            setEditingCell,
            handleRevertRow: stableRevertRow,
            deletedRowKeys,
        }),
        [
            selectedCells,
            lastSelected,
            selectedRowKeys,
            editedCells,
            editingCell,
            editValue,
            editReadonlySuffix,
            deletedRowKeys,
            stableCellMouseDown,
            stableCellMouseEnter,
            stableCellDoubleClick,
            stableCellContextMenu,
            stableCellNavigate,
            stableSelectionRange,
            selectionAnchor,
            stableColumnHeaderMouseDown,
            stableColumnHeaderMouseEnter,
            stableRowHeaderMouseDown,
            stableRowHeaderMouseEnter,
            stableRowHeaderClick,
            stableRowHeaderContextMenu,
            stableRevertRow,
        ],
    );

    return {
        editingCell,
        editValue,
        setEditValue,
        setEditingCell,
        commitEdit,
        emitSaveShortcut,
        handleRevertRow,
        tableMeta,
    };
}
