// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';

import { DOM_EVENT } from '../../../lib/constants';
import { emitCommand } from '../../../lib/commandBus';
import { useResultPanelCommands } from './useResultPanelCommands';

function Harness({ onSaveRequest }: { onSaveRequest: () => Promise<void> }) {
    // Blurring the editor commits the cell, which is what makes the change pending.
    const [pending, setPending] = React.useState(false);
    useResultPanelCommands({
        tabId: 'tab-1',
        result: undefined,
        viewMode: false,
        hasPendingChanges: pending,
        isSavingDraftRows: false,
        onSaveRequest,
        keepFilterFocusRef: { current: false },
        containerRef: { current: null },
        resetEditState: () => undefined,
        hasColumns: true,
        openExportModal: () => undefined,
    } as never);
    return (
        <div className='rt-floating-editor-anchor'>
            <textarea aria-label='cell' onBlur={() => setPending(true)} />
        </div>
    );
}

describe('useResultPanelCommands save', () => {
    it('commits the cell being edited before saving', async () => {
        vi.useFakeTimers();
        const onSaveRequest = vi.fn().mockResolvedValue(undefined);
        render(<Harness onSaveRequest={onSaveRequest} />);
        screen.getByLabelText('cell').focus();

        act(() => emitCommand(DOM_EVENT.SAVE_TAB_ACTION, 'tab-1'));
        await act(async () => {
            vi.runAllTimers();
        });

        expect(onSaveRequest).toHaveBeenCalledTimes(1);
        vi.useRealTimers();
    });
});
