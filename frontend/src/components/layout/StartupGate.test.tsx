// SPDX-License-Identifier: GPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { StartupGate } from './StartupGate';

describe('StartupGate', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('offers a retry only after a stalled start', () => {
        render(<StartupGate phase='bootstrapping' />);
        expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();

        act(() => {
            vi.advanceTimersByTime(15_000);
        });
        expect(screen.getByText('This is taking longer than expected.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });

    it('reloads the window when Retry is pressed', () => {
        const reload = vi.fn();
        const original = window.location;
        Object.defineProperty(window, 'location', {
            configurable: true,
            value: { ...original, reload },
        });
        try {
            render(<StartupGate phase='autoOpening' />);
            act(() => {
                vi.advanceTimersByTime(15_000);
            });
            fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
            expect(reload).toHaveBeenCalledTimes(1);
        } finally {
            Object.defineProperty(window, 'location', { configurable: true, value: original });
        }
    });
});
