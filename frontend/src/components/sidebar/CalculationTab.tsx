// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { computeColumnStats, type ColumnStats } from '../../lib/columnStats';
import { useCalculationStore } from '../../stores/calculationStore';

const ROWS: Array<{ label: string; read: (stats: ColumnStats) => string | number | undefined }> = [
    { label: 'Count', read: s => s.count },
    { label: 'Count Distinct', read: s => s.countDistinct },
    { label: 'Minimum', read: s => s.min },
    { label: 'Sum', read: s => s.sum },
    { label: 'Count Nulls', read: s => s.countNulls },
    { label: 'Mode', read: s => s.mode },
    { label: 'Median', read: s => s.median },
    { label: 'Maximum', read: s => s.max },
    { label: 'Average', read: s => s.average },
];

/** Statistics over the cells selected in the result grid, one block per column. */
export const CalculationTab: React.FC = () => {
    const columns = useCalculationStore(state => state.columns);
    const stats = React.useMemo(
        () => columns.map(column => computeColumnStats(column.values)),
        [columns],
    );

    if (columns.length === 0) {
        return (
            <p className='px-1 py-2 text-small text-muted-foreground'>
                Select cells or a column in the result grid to see their statistics.
            </p>
        );
    }

    return (
        <div className='h-full min-w-0 overflow-auto text-small'>
            <div className='grid grid-cols-[minmax(6rem,2fr)_3fr] border-b border-border px-1 py-1 text-label font-semibold uppercase tracking-wide text-muted-foreground'>
                <span>Function</span>
                <span>Value</span>
            </div>
            {columns.map((column, index) => (
                <section key={column.name} className='mb-2'>
                    {/* One column needs no heading: the selection already says which. */}
                    {columns.length > 1 && (
                        <h3 className='flex items-baseline gap-2 px-1 py-1 font-semibold text-foreground'>
                            <span className='truncate'>{column.name}</span>
                            <span className='truncate text-label font-normal text-muted-foreground'>
                                {column.dataType}
                            </span>
                        </h3>
                    )}
                    {ROWS.map(row => {
                        const value = row.read(stats[index]);
                        return (
                            <div
                                key={row.label}
                                className='grid grid-cols-[minmax(6rem,2fr)_3fr] gap-2 px-1 py-0.5 pl-3'
                            >
                                <span className='text-muted-foreground'>{row.label}</span>
                                <span className='rt-data-font select-text break-all'>
                                    {value ?? ''}
                                </span>
                            </div>
                        );
                    })}
                </section>
            ))}
        </div>
    );
};
