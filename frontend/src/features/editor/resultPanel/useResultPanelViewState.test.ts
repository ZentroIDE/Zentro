// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';

import { WINDOW_SIZE } from '../../../stores/result/types';

import { loadedRowCount } from './useResultPanelViewState';

describe('loadedRowCount', () => {
    it('is the window size until rows start sliding out of memory', () => {
        expect(loadedRowCount(0, 1000, 0)).toBe(1000);
        expect(loadedRowCount(undefined, 1000, 2)).toBe(1002);
    });

    it('keeps counting rows that scrolled out of the in-memory window', () => {
        // 6,500 rows fetched, only the last WINDOW_SIZE still held: the last row on screen is #6,500.
        expect(loadedRowCount(6500 - WINDOW_SIZE, WINDOW_SIZE, 0)).toBe(6500);
    });
});
