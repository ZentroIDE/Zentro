// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useRef, useState } from 'react';

import { parseCellKey } from '../cells/cellUtils';
import { DataTableMeta } from '../types';

interface UseCellEditorStateArgs {
    columns: string[];
    blurredColumnIndexes?: DataTableMeta['blurredColumnIndexes'];
}

/** The open cell editor's state. Shared by selection (which closes it) and editing (which drives it). */
export function useCellEditorState({ columns, blurredColumnIndexes }: UseCellEditorStateArgs) {
    const [editingCell, setEditingCell] = useState<string | null>(null);
    const [editValue, setEditValue] = useState<string>('');
    const [editReadonlySuffix, setEditReadonlySuffix] = useState('');
    const editValueRef = useRef(editValue);
    const editReadonlySuffixRef = useRef(editReadonlySuffix);
    const editingCellRef = useRef(editingCell);

    useEffect(() => {
        editValueRef.current = editValue;
    }, [editValue]);
    useEffect(() => {
        editReadonlySuffixRef.current = editReadonlySuffix;
    }, [editReadonlySuffix]);
    useEffect(() => {
        editingCellRef.current = editingCell;
    }, [editingCell]);

    // Blur can be switched on while a cell is open in the editor; close it rather than leave
    // the plaintext editable.
    useEffect(() => {
        if (!editingCell || !blurredColumnIndexes) return;
        const colIdx = columns.indexOf(parseCellKey(editingCell).columnKey);
        if (blurredColumnIndexes[colIdx]) {
            setEditingCell(null);
            setEditReadonlySuffix('');
        }
    }, [blurredColumnIndexes, columns, editingCell]);

    return {
        editingCell,
        setEditingCell,
        editValue,
        setEditValue,
        editReadonlySuffix,
        setEditReadonlySuffix,
        editingCellRef,
        editValueRef,
        editReadonlySuffixRef,
    };
}

export type CellEditorState = ReturnType<typeof useCellEditorState>;
