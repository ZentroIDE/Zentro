// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ContextSearchDialog } from './ContextSearchDialog';
import { ToastProvider } from './Toast';

describe('ContextSearchDialog', () => {
    it('keeps the input focused after a scope row is clicked', () => {
        render(
            <ToastProvider>
                <ContextSearchDialog onClose={vi.fn()} initialQuery='@' />
            </ToastProvider>,
        );

        const input = screen.getByRole('combobox') as HTMLInputElement;
        const fieldRow = screen.getByText('Find tables by a column name');

        // A mouse click on a non-focusable row moves focus off the input.
        input.blur();
        fireEvent.click(fieldRow);

        expect(input.value).toBe('@field');
        expect(document.activeElement).toBe(input);
    });
});
