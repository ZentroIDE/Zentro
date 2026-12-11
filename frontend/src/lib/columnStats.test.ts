// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import { computeColumnStats } from './columnStats';

describe('computeColumnStats', () => {
    it('summarises a numeric column and compares numerically', () => {
        const stats = computeColumnStats(['5', '22', '5', '10', null]);

        expect(stats).toEqual({
            count: 4,
            countDistinct: 3,
            countNulls: 1,
            min: '5',
            max: '22',
            mode: '5',
            median: '7.5',
            sum: '42',
            average: '10.5',
        });
    });

    it('sorts "9" before "10" for numbers but not for text', () => {
        expect(computeColumnStats(['10', '9']).min).toBe('9');
        expect(computeColumnStats(['10', '9', 'x']).min).toBe('10');
    });

    it('leaves sum and average out of a text column', () => {
        const stats = computeColumnStats(['1.0.10', '1.0.5', '1.0.5']);

        expect(stats.sum).toBeUndefined();
        expect(stats.average).toBeUndefined();
        expect(stats.mode).toBe('1.0.5');
        expect(stats.median).toBe('1.0.5');
    });

    it('avoids float noise and handles an empty or all-null column', () => {
        expect(computeColumnStats(['0.1', '0.2']).sum).toBe('0.3');
        expect(computeColumnStats([null, undefined])).toMatchObject({ count: 0, countNulls: 2 });
        expect(computeColumnStats([])).toMatchObject({ count: 0, countNulls: 0 });
    });
});
