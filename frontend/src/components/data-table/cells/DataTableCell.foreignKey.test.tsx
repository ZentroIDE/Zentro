// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DataTableCell } from './DataTableCell';
import { ForeignKeyLinksContext } from './foreignKeyLinks';

const cell = (over: { isNull?: boolean; columnKey?: string } = {}) => (
    <DataTableCell
        stringValue='7'
        displayValue='7'
        extensionNode={null}
        columnKey={over.columnKey ?? 'user_id'}
        isSelected={false}
        isActive={false}
        isDirty={false}
        isDeleted={false}
        isBlurred={false}
        isNull={over.isNull ?? false}
        rowKey='p:0'
        colIdx={1}
    />
);

describe('DataTableCell foreign key link', () => {
    const links = (navigate = vi.fn()) => ({
        labels: new Map([['user_id', 'public.users (fk_user)']]),
        navigate,
    });

    it('offers a jump on a foreign key column and reports the row and column', () => {
        const navigate = vi.fn();
        render(
            <ForeignKeyLinksContext.Provider value={links(navigate)}>
                {cell()}
            </ForeignKeyLinksContext.Provider>,
        );

        fireEvent.click(screen.getByTitle('Navigate to public.users (fk_user)'));

        expect(navigate).toHaveBeenCalledWith('p:0', 'user_id');
    });

    it('shows no link on other columns, on NULL, or without links', () => {
        const { rerender } = render(
            <ForeignKeyLinksContext.Provider value={links()}>
                {cell({ columnKey: 'role' })}
            </ForeignKeyLinksContext.Provider>,
        );
        expect(screen.queryByTitle(/Navigate to/)).toBeNull();

        rerender(
            <ForeignKeyLinksContext.Provider value={links()}>
                {cell({ isNull: true })}
            </ForeignKeyLinksContext.Provider>,
        );
        expect(screen.queryByTitle(/Navigate to/)).toBeNull();

        rerender(cell());
        expect(screen.queryByTitle(/Navigate to/)).toBeNull();
    });
});
