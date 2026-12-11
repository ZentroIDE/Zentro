// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { useCalculationStore, type CalculationColumn } from '../../../stores/calculationStore';
import { parseCellId } from '../resultPanelUtils';
import type { ResultPanelCalculationSyncDeps } from './types';

/** Feeds the Calculation sidebar with the values of the selected cells, grouped by column. */
export function useResultPanelCalculationSync({
    result,
    showRightSidebar,
    selectedCells,
    selectedRowKeys,
    displayRowsByKey,
    getPersistedRowValues,
    columnDefsByName,
}: ResultPanelCalculationSyncDeps) {
    const setColumns = useCalculationStore(state => state.setColumns);

    React.useEffect(() => {
        if (!showRightSidebar || !result?.isDone) {
            setColumns([]);
            return;
        }

        const rowValues = (rowKey: string) => {
            const row = displayRowsByKey.get(rowKey);
            if (!row) return undefined;
            return row.kind === 'persisted'
                ? getPersistedRowValues(row.persistedIndex as number)
                : row.values;
        };

        // Whole rows picked from the row header have no cell ids, so they count every column.
        const cells =
            selectedCells.size > 0
                ? Array.from(selectedCells).map(parseCellId)
                : selectedRowKeys.flatMap(rowKey =>
                      result.columns.map((_, colIdx) => ({ rowKey, colIdx })),
                  );

        const byColumn = new Map<number, CalculationColumn>();
        for (const { rowKey, colIdx } of cells) {
            const values = rowValues(rowKey);
            const name = result.columns[colIdx];
            if (!values || name === undefined) continue;
            let column = byColumn.get(colIdx);
            if (!column) {
                column = {
                    name,
                    dataType: columnDefsByName.get(name)?.DataType ?? '',
                    values: [],
                };
                byColumn.set(colIdx, column);
            }
            column.values.push(values[colIdx]);
        }
        setColumns(
            Array.from(byColumn.entries())
                .sort(([a], [b]) => a - b)
                .map(([, column]) => column),
        );
    }, [
        columnDefsByName,
        displayRowsByKey,
        getPersistedRowValues,
        result,
        selectedCells,
        selectedRowKeys,
        setColumns,
        showRightSidebar,
    ]);
}
