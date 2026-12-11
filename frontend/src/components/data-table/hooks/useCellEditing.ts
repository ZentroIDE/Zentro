// SPDX-License-Identifier: GPL-3.0-only

import { useCallback, useEffect, useRef } from 'react';

import { DisplayRow, DraftRow } from '../../../lib/dataEditing';
import {
    CellEditPayload,
    CellValue,
    DataTableMeta,
    EditedCells,
    RowKey,
    SelectedCells,
} from '../types';
import {
    makeCellKey,
    parseCellKey,
    mergeDatetimeEditableValue,
    splitDatetimeEditableValue,
} from '../cells/cellUtils';
import { applyDraftRowValueChanges } from '../cells/draftRowUpdates';

import { CellEditorState } from './useCellEditorState';
import { CellSelection } from './useCellSelection';

interface UseCellEditingArgs {
    isDone: boolean;
    isEditable: boolean;
    columns: string[];
    draftRows: DraftRow[];
    displayRows: DisplayRow[];
    displayRowsByKey: Map<string, DisplayRow>;
    editedCells: EditedCells;
    blurredColumnIndexes?: DataTableMeta['blurredColumnIndexes'];
    onSelectedCellsChange: (cells: SelectedCells) => void;
    onReadOnlyEditAttempt?: () => void;
    onBlurredEditAttempt?: () => void;
    onCellEdit?: (payload: CellEditPayload) => void;
    onDraftRowsChange?: (draftRows: DraftRow[]) => void;
    onEditedCellsChange?: (editedCells: EditedCells) => void;
    editor: CellEditorState;
    selection: Pick<CellSelection, 'pendingSelectionRef' | 'moveCursor'>;
    revert: {
        isRowDirty: (rowKey: RowKey) => boolean;
        getRevertTargetRowKeys: (rowKey: RowKey) => RowKey[];
        handleRevertRow: (rowKey: RowKey) => void;
    };
}

/** Opening a cell for edit, and committing it (to the edited-cells / draft-rows overlays). */
export function useCellEditing({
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
}: UseCellEditingArgs) {
    const {
        editingCellRef,
        editValueRef,
        editReadonlySuffixRef,
        setEditingCell,
        setEditValue,
        setEditReadonlySuffix,
    } = editor;
    const { pendingSelectionRef, moveCursor } = selection;
    const { isRowDirty, getRevertTargetRowKeys, handleRevertRow } = revert;

    const displayRowsRef = useRef(displayRows);
    useEffect(() => {
        displayRowsRef.current = displayRows;
    }, [displayRows]);

    const commitEdit = useCallback(
        async (options?: { nextDirection?: 1 | -1 }) => {
            const currentEditingCell = editingCellRef.current;
            if (!currentEditingCell) return;

            const { rowKey, columnKey } = parseCellKey(currentEditingCell);
            const colIdx = columns.indexOf(columnKey);
            const displayRow = displayRowsRef.current.find(row => row.key === rowKey);
            if (!displayRow) return;

            const nextValue = mergeDatetimeEditableValue(
                editValueRef.current,
                editReadonlySuffixRef.current,
            );
            const originalValue: CellValue = displayRow.values[colIdx] ?? null;

            if (displayRow.kind === 'persisted') {
                const editKey = makeCellKey(rowKey, columnKey);
                if (nextValue === (originalValue ?? '')) {
                    if (editKey in editedCells) {
                        const next = { ...editedCells };
                        delete next[editKey];
                        onEditedCellsChange?.(next);
                    }
                } else {
                    onEditedCellsChange?.({ ...editedCells, [editKey]: nextValue });
                    onCellEdit?.({
                        rowKey,
                        columnKey,
                        colIndex: colIdx,
                        oldValue: originalValue,
                        newValue: nextValue,
                    });
                }
            } else if (displayRow.draft) {
                if (nextValue !== (originalValue ?? '')) {
                    const updated = applyDraftRowValueChanges(draftRows, [
                        { rowKey: displayRow.key, colIdx, value: nextValue },
                    ]);
                    onDraftRowsChange?.(updated);
                }
            }

            if (options?.nextDirection !== undefined) {
                let nextColIdx = colIdx + options.nextDirection;
                // Tab skips blurred columns: they can't be edited.
                while (
                    nextColIdx >= 0 &&
                    nextColIdx < columns.length &&
                    blurredColumnIndexes?.[nextColIdx]
                ) {
                    nextColIdx += options.nextDirection;
                }
                if (nextColIdx >= 0 && nextColIdx < columns.length) {
                    pendingSelectionRef.current = null;
                    const nextCol = columns[nextColIdx];
                    const nextCellKey = makeCellKey(rowKey, nextCol);
                    const nextEditKey = makeCellKey(rowKey, nextCol);
                    const nextCellValue =
                        displayRow.kind === 'persisted'
                            ? (editedCells[nextEditKey] ?? displayRow.values[nextColIdx] ?? '')
                            : (displayRow.values[nextColIdx] ?? '');
                    const nextParts = splitDatetimeEditableValue(nextCellValue);
                    setEditingCell(nextCellKey);
                    setEditReadonlySuffix(nextParts.suffix);
                    setEditValue(nextParts.editableValue);
                    onSelectedCellsChange({ [nextCellKey]: true });
                    moveCursor(nextCellKey, nextColIdx);
                    return;
                }
            }

            setEditingCell(null);
            setEditReadonlySuffix('');
            if (pendingSelectionRef.current) {
                const { cellKey, colIdx: pendingColIdx } = pendingSelectionRef.current;
                pendingSelectionRef.current = null;
                onSelectedCellsChange({ [cellKey]: true });
                moveCursor(cellKey, pendingColIdx);
                return;
            }

            onSelectedCellsChange({ [makeCellKey(rowKey, columnKey)]: true });
            moveCursor(currentEditingCell, colIdx);
        },
        [
            blurredColumnIndexes,
            columns,
            draftRows,
            editedCells,
            onCellEdit,
            onDraftRowsChange,
            onEditedCellsChange,
            onSelectedCellsChange,
        ],
    );

    const handleCellDoubleClick = useCallback(
        (rowKey: string, colIdx: number, val: string) => {
            if (!isDone) return;
            const displayRow = displayRowsByKey.get(rowKey);
            if (!displayRow) return;
            if (isRowDirty(rowKey) && getRevertTargetRowKeys(rowKey).length > 1) {
                handleRevertRow(rowKey);
                return;
            }
            if (displayRow.kind === 'persisted' && !isEditable) {
                onReadOnlyEditAttempt?.();
                return;
            }
            if (blurredColumnIndexes?.[colIdx]) {
                onBlurredEditAttempt?.();
                return;
            }

            const col = columns[colIdx] ?? `col_${colIdx}`;
            const cellKey = makeCellKey(rowKey, col);
            const { editableValue, suffix } = splitDatetimeEditableValue(val);
            pendingSelectionRef.current = null;
            setEditingCell(cellKey);
            setEditReadonlySuffix(suffix);
            setEditValue(editableValue);
            onSelectedCellsChange({ [cellKey]: true });
            moveCursor(cellKey, colIdx);
        },
        [
            blurredColumnIndexes,
            columns,
            displayRowsByKey,
            getRevertTargetRowKeys,
            handleRevertRow,
            isDone,
            isEditable,
            isRowDirty,
            onBlurredEditAttempt,
            onReadOnlyEditAttempt,
            onSelectedCellsChange,
        ],
    );

    return { commitEdit, handleCellDoubleClick };
}
