// SPDX-License-Identifier: GPL-3.0-only

import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
    Command,
    CommandInput,
    CommandList,
    PaletteItem,
    PaletteItemBadge,
    SpotlightDialog,
    SpotlightPanel,
} from './command';

function renderSpotlight() {
    const onOpenChange = vi.fn();
    render(
        <SpotlightDialog open onOpenChange={onOpenChange} title='Search' description='Search'>
            <SpotlightPanel>
                <button type='button'>inside</button>
            </SpotlightPanel>
        </SpotlightDialog>,
    );
    return onOpenChange;
}

describe('SpotlightDialog', () => {
    it('closes when the backdrop beside the panel is pressed', () => {
        const onOpenChange = renderSpotlight();
        fireEvent.pointerDown(screen.getByRole('dialog'));
        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('stays open when the panel itself is pressed', () => {
        const onOpenChange = renderSpotlight();
        fireEvent.pointerDown(screen.getByRole('button', { name: 'inside' }));
        expect(onOpenChange).not.toHaveBeenCalled();
    });
});

describe('PaletteItem', () => {
    // cmdk filters/renders rows inside <Command>/<CommandList>; a bare
    // PaletteItem outside that context wouldn't mount at all.
    function renderInCommand(children: ReactNode) {
        return render(
            <Command shouldFilter={false}>
                <CommandList>{children}</CommandList>
            </Command>,
        );
    }

    it('renders icon, label, description and meta in one row', () => {
        renderInCommand(
            <PaletteItem
                value='row'
                icon={<svg data-testid='row-icon' />}
                label='app.orders'
                description='from app'
                meta={<PaletteItemBadge>active</PaletteItemBadge>}
            />,
        );
        expect(screen.getByTestId('row-icon')).toBeInTheDocument();
        expect(screen.getByText('app.orders')).toBeInTheDocument();
        expect(screen.getByText('from app')).toBeInTheDocument();
        expect(screen.getByText('active')).toBeInTheDocument();
    });

    it('is always clickable, so every row shows a pointer cursor (CommandItem defaults to cursor-default)', () => {
        renderInCommand(<PaletteItem value='row' label='app.orders' />);
        expect(screen.getByText('app.orders').closest('[cmdk-item]')?.className).toContain(
            'cursor-pointer',
        );
    });

    it('every mode-independent row shares the same height and padding', () => {
        renderInCommand(
            <>
                <PaletteItem value='a' label='Row A' />
                <PaletteItem value='b' label='Row B' tone='primary' />
            </>,
        );
        const [rowA, rowB] = screen.getAllByText(/^Row [AB]$/).map(el => el.closest('[cmdk-item]'));
        expect(rowA?.className).toContain('h-8');
        expect(rowB?.className).toContain('h-8');
        // tone is the only thing that differs between the two recipes.
        expect(rowA?.className).not.toContain('ui-interactive-command-item-primary');
        expect(rowB?.className).toContain('ui-interactive-command-item-primary');
    });

    it('shows disabledReason as the row title only while disabled', () => {
        const { rerender } = renderInCommand(
            <PaletteItem
                value='row'
                label='Create branch'
                disabled
                disabledReason='Type a name first'
            />,
        );
        expect(screen.getByText('Create branch').closest('[cmdk-item]')).toHaveAttribute(
            'title',
            'Type a name first',
        );

        rerender(
            <Command shouldFilter={false}>
                <CommandList>
                    <PaletteItem
                        value='row'
                        label='Create branch'
                        disabledReason='Type a name first'
                    />
                </CommandList>
            </Command>,
        );
        expect(screen.getByText('Create branch').closest('[cmdk-item]')).not.toHaveAttribute(
            'title',
        );
    });
});

describe('CommandInput accessory', () => {
    it('lays the accessory out inline next to the input, not over it', () => {
        render(
            <Command shouldFilter={false}>
                <CommandInput hideIcon accessory={<span data-testid='accessory'>#tab</span>} />
            </Command>,
        );
        const accessory = screen.getByTestId('accessory');
        expect(accessory.className).not.toContain('absolute');
        // Sibling of the <input> inside the same flex row (cmdk-input-wrapper).
        expect(accessory.parentElement?.querySelector('input')).toBeInTheDocument();
    });
});
