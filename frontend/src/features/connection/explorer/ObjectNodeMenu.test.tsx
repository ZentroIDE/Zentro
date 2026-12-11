// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ContextMenu, ContextMenuTrigger } from '../../../components/ui';
import { ObjectNodeMenu } from './ObjectNodeMenu';

const setClipboardText = vi.fn((_text: string) => Promise.resolve());
vi.mock('../../../services/clipboardService', () => ({
    setClipboardText: (text: string) => setClipboardText(text),
}));

const renderMenu = (isTableCategory: boolean) => {
    render(
        <ContextMenu>
            <ContextMenuTrigger>
                <span>row</span>
            </ContextMenuTrigger>
            <ObjectNodeMenu
                itemName='categories'
                readOnlyMode={false}
                isTableCategory={isTableCategory}
                supportsDropCascade
                supportsTruncate
                supportsTruncateCascade
                supportsTruncateRestartIdentity
                onRequestDrop={vi.fn()}
                onRequestTruncate={vi.fn()}
                onRefreshSchema={vi.fn(() => Promise.resolve())}
                onExportData={vi.fn()}
                onImportData={vi.fn()}
            />
        </ContextMenu>,
    );
    fireEvent.contextMenu(screen.getByText('row'));
};

describe('ObjectNodeMenu copy name', () => {
    it('copies the table name', async () => {
        renderMenu(true);

        fireEvent.click(await screen.findByText('Copy table name'));

        await waitFor(() => expect(setClipboardText).toHaveBeenCalledWith('categories'));
    });

    it('uses a generic label for non-table objects', async () => {
        renderMenu(false);

        expect(await screen.findByText('Copy name')).toBeInTheDocument();
    });
});
