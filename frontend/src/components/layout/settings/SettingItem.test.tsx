// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SettingAction } from './SettingItem';

describe('SettingAction', () => {
    it('places the controls after the title and description, stacked', () => {
        render(
            <SettingAction title='Refresh license' description='Checks the license server.'>
                <button type='button'>Refresh</button>
            </SettingAction>,
        );

        const description = screen.getByText('Checks the license server.');
        const button = screen.getByRole('button', { name: 'Refresh' });

        expect(
            description.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        // The row is a column: a side-by-side row would put the controls beside the text.
        expect(button.parentElement?.parentElement?.className).toContain('flex-col');
        expect(button.parentElement?.className).toContain('flex-wrap');
    });
});
