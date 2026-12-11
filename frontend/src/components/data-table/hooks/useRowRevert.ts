// SPDX-License-Identifier: GPL-3.0-only

import { useCallback } from 'react';

import { DisplayRow } from '../../../lib/dataEditing';
import { parseCellKey } from '../cells/cellUtils';
import {
    DeletedRowKeys,
    EditedCells,
    RevertPayload,
    RowKey,
    SelectedCells,
    SelectedRowKeys,
} from '../types';

function getSelectedRowKeysFromCells(selectedCells: SelectedCells): RowKey[] {
    return Array.from(
        new Set(Object.keys(selectedCells).map(cellKey => parseCellKey(cellKey).rowKey)),
    );
}

interface UseRowRevertArgs {
    displayRowsByKey: Map<string, DisplayRow>;
    selectedCells: SelectedCells;
    selectedRowKeys: SelectedRowKeys;
    editedCells: EditedCells;
    deletedRowKeys: DeletedRowKeys;
    onRevert?: (payload: RevertPayload) => void;
    onRemoveDraftRows?: (draftIds: string[]) => void;
    onEditedCellsChange?: (editedCells: EditedCells) => void;
    onDeletedRowKeysChange?: (deletedRowKeys: DeletedRowKeys) => void;
}

/** Dirty-row bookkeeping and "revert this row (or the whole multi-row selection)". */
export function useRowRevert({
    displayRowsByKey,
    selectedCells,
    selectedRowKeys,
    editedCells,
    deletedRowKeys,
    onRevert,
    onRemoveDraftRows,
    onEditedCellsChange,
    onDeletedRowKeysChange,
}: UseRowRevertArgs) {
    const isRowDirty = useCallback(
        (rowKey: RowKey) => {
            const displayRow = displayRowsByKey.get(rowKey);
            if (!displayRow) return false;
            if (displayRow.kind === 'draft') return true;
            if (deletedRowKeys[rowKey]) return true;
            return Object.keys(editedCells).some(
                cellKey => parseCellKey(cellKey).rowKey === rowKey,
            );
        },
        [deletedRowKeys, displayRowsByKey, editedCells],
    );

    const getRevertTargetRowKeys = useCallback(
        (rowKey: RowKey) => {
            const headerSelectedRowKeys = Object.keys(selectedRowKeys);
            if (headerSelectedRowKeys.length > 1 && selectedRowKeys[rowKey]) {
                return headerSelectedRowKeys;
            }

            const cellSelectedRowKeys = getSelectedRowKeysFromCells(selectedCells);
            if (cellSelectedRowKeys.length > 1 && cellSelectedRowKeys.includes(rowKey)) {
                return cellSelectedRowKeys;
            }

            return [rowKey];
        },
        [selectedCells, selectedRowKeys],
    );

    const handleRevertRow = useCallback(
        (rowKey: string) => {
            const targetRowKeys = getRevertTargetRowKeys(rowKey).filter(isRowDirty);
            if (targetRowKeys.length === 0) return;

            const nextEdited = { ...editedCells };
            const nextDeleted = { ...deletedRowKeys };
            const draftIdsToRemove: string[] = [];

            targetRowKeys.forEach(targetRowKey => {
                const displayRow = displayRowsByKey.get(targetRowKey);
                if (!displayRow) return;

                if (displayRow.kind === 'draft') {
                    if (displayRow.draft?.id) draftIdsToRemove.push(displayRow.draft.id);
                    return;
                }

                onRevert?.({ rowKey: targetRowKey });
                Object.keys(nextEdited).forEach(cellKey => {
                    if (parseCellKey(cellKey).rowKey === targetRowKey) {
                        delete nextEdited[cellKey];
                    }
                });
                delete nextDeleted[targetRowKey];
            });

            if (draftIdsToRemove.length > 0) {
                onRemoveDraftRows?.(draftIdsToRemove);
            }

            onEditedCellsChange?.(nextEdited);
            onDeletedRowKeysChange?.(nextDeleted);
        },
        [
            deletedRowKeys,
            displayRowsByKey,
            editedCells,
            getRevertTargetRowKeys,
            isRowDirty,
            onDeletedRowKeysChange,
            onEditedCellsChange,
            onRemoveDraftRows,
            onRevert,
        ],
    );

    return { isRowDirty, getRevertTargetRowKeys, handleRevertRow };
}
