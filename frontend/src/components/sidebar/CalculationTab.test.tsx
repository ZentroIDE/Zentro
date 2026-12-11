// SPDX-License-Identifier: GPL-3.0-only

import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { act } from 'react';
import { useCalculationStore } from '../../stores/calculationStore';
import { CalculationTab } from './CalculationTab';

describe('CalculationTab', () => {
    beforeEach(() => {
        useCalculationStore.setState({ columns: [] });
    });

    it('asks for a selection when nothing is selected', () => {
        render(<CalculationTab />);

        expect(screen.getByText(/Select cells or a column/)).toBeTruthy();
    });

    it('drops the column heading when only one column is selected', () => {
        render(<CalculationTab />);
        act(() => {
            useCalculationStore
                .getState()
                .setColumns([{ name: 'rank', dataType: 'integer', values: ['5'] }]);
        });

        expect(screen.queryByText('rank')).toBeNull();
        expect(screen.getByText('Count')).toBeTruthy();
    });

    it('shows each selected column with its numbers and no Sum for text', () => {
        render(<CalculationTab />);
        act(() => {
            useCalculationStore.getState().setColumns([
                { name: 'rank', dataType: 'integer', values: ['5', '22', null] },
                { name: 'version', dataType: 'text', values: ['1.0.5', '1.0.10'] },
            ]);
        });

        const rank = screen.getByText('rank').closest('section') as HTMLElement;
        expect(within(rank).getByText('Sum').nextSibling?.textContent).toBe('27');
        expect(within(rank).getByText('Count Nulls').nextSibling?.textContent).toBe('1');

        const version = screen.getByText('version').closest('section') as HTMLElement;
        expect(within(version).getByText('Sum').nextSibling?.textContent).toBe('');
        expect(within(version).getByText('Count Distinct').nextSibling?.textContent).toBe('2');
    });
});
