// SPDX-License-Identifier: GPL-3.0-only

export type StatValue = string | null | undefined;

export interface ColumnStats {
    /** Non-null values. */
    count: number;
    countDistinct: number;
    countNulls: number;
    min: string;
    max: string;
    mode: string;
    median: string;
    /** Only set when every non-null value is a number. */
    sum?: string;
    average?: string;
}

function toNumber(value: string): number {
    return value.trim() === '' ? Number.NaN : Number(value);
}

// Keeps 0.1 + 0.2 from showing as 0.30000000000000004.
function formatNumber(value: number): string {
    return String(Number(value.toFixed(10)));
}

/**
 * The numbers behind the Calculation panel. Min, max and median compare numerically when the
 * whole column is numeric and as text otherwise; sum and average exist only for numeric columns.
 * shortcut: sums use JS doubles, so bigint columns lose precision past 2^53, switch to BigInt then.
 */
export function computeColumnStats(values: readonly StatValue[]): ColumnStats {
    const present = values.filter((v): v is string => v !== null && v !== undefined);
    const countNulls = values.length - present.length;
    if (present.length === 0) {
        return { count: 0, countDistinct: 0, countNulls, min: '', max: '', mode: '', median: '' };
    }

    const numbers = present.map(toNumber);
    const numeric = numbers.every(Number.isFinite);
    const sorted = numeric
        ? [...present].sort((a, b) => toNumber(a) - toNumber(b))
        : [...present].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

    const frequency = new Map<string, number>();
    for (const value of present) frequency.set(value, (frequency.get(value) ?? 0) + 1);
    let mode = '';
    let modeCount = 0;
    for (const [value, times] of frequency) {
        if (times > modeCount) {
            mode = value;
            modeCount = times;
        }
    }

    const middle = Math.floor(sorted.length / 2);
    const median =
        numeric && sorted.length % 2 === 0
            ? formatNumber((toNumber(sorted[middle - 1]) + toNumber(sorted[middle])) / 2)
            : sorted[middle];

    const stats: ColumnStats = {
        count: present.length,
        countDistinct: frequency.size,
        countNulls,
        min: sorted[0],
        max: sorted[sorted.length - 1],
        mode,
        median,
    };
    if (numeric) {
        const total = numbers.reduce((acc, n) => acc + n, 0);
        stats.sum = formatNumber(total);
        stats.average = formatNumber(total / numbers.length);
    }
    return stats;
}
