// SPDX-License-Identifier: GPL-3.0-only

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ok } from '../../../shared/kernel';
import type { WriteGuardNotice } from '../../../lib/writeSafety/useWriteSafetyGuard';
import type { ResultPanelSaveFlowDeps } from './types';

const mocks = vi.hoisted(() => ({
    executeUpdateSync: vi.fn(),
    executePinnedUpdateSync: vi.fn(),
}));

vi.mock('../../../platform/apiGatewayRuntime', () => ({
    getApiGateway: () => ({
        query: {
            executeUpdateSync: mocks.executeUpdateSync,
            executePinnedUpdateSync: mocks.executePinnedUpdateSync,
        },
    }),
}));

import { useResultPanelSaveFlow } from './useResultPanelSaveFlow';

function makeDeps(overrides: Partial<ResultPanelSaveFlowDeps> = {}): ResultPanelSaveFlowDeps {
    return {
        tabId: 'tab-1',
        result: undefined,
        viewMode: false,
        hasPendingChanges: true,
        generatePendingScript: () => 'DELETE FROM users WHERE id = 1;',
        guardSql: vi.fn().mockResolvedValue({ allowed: true }),
        resolveDeleteNotice: vi.fn().mockResolvedValue(null),
        onReloadResult: vi.fn(),
        handleDirectExecute: vi.fn(async runner => {
            await runner('');
            return true;
        }),
        toast: { error: vi.fn() },
        ...overrides,
    };
}

const notice: WriteGuardNotice = { content: () => null };

describe('useResultPanelSaveFlow relationship notice', () => {
    beforeEach(() => {
        mocks.executeUpdateSync.mockReset().mockResolvedValue(ok(1));
        mocks.executePinnedUpdateSync.mockReset().mockResolvedValue(ok(1));
    });

    it('opens the one write confirmation without waiting for the notice', async () => {
        const deps = makeDeps({
            // Never settles: the guard must still be asked straight away.
            resolveDeleteNotice: vi.fn(() => new Promise<WriteGuardNotice | null>(() => {})),
        });
        const { result } = renderHook(() => useResultPanelSaveFlow(deps));

        await act(async () => {
            await result.current.handleSaveRequest();
        });

        expect(deps.guardSql).toHaveBeenCalledWith('DELETE FROM users WHERE id = 1;', 'Execute', {
            notice: expect.any(Promise),
        });
        expect(mocks.executeUpdateSync).toHaveBeenCalledTimes(1);
    });

    it('hands the resolved notice to the guard', async () => {
        const deps = makeDeps({ resolveDeleteNotice: vi.fn().mockResolvedValue(notice) });
        const { result } = renderHook(() => useResultPanelSaveFlow(deps));

        await act(async () => {
            await result.current.handleSaveRequest();
        });

        const options = vi.mocked(deps.guardSql).mock.calls[0][2];
        await expect(options?.notice).resolves.toBe(notice);
    });

    it('stops without executing or reloading when the user backs out of the confirmation', async () => {
        const deps = makeDeps({
            resolveDeleteNotice: vi.fn().mockResolvedValue(notice),
            guardSql: vi.fn().mockResolvedValue({ allowed: false }),
        });
        const { result } = renderHook(() => useResultPanelSaveFlow(deps));

        await act(async () => {
            await result.current.handleSaveRequest();
        });

        expect(mocks.executeUpdateSync).not.toHaveBeenCalled();
        expect(deps.onReloadResult).not.toHaveBeenCalled();
        expect(deps.toast.error).not.toHaveBeenCalled();
    });

    it('reports a declined save to the unsaved-changes banner as not saved', async () => {
        const deps = makeDeps({
            resolveDeleteNotice: vi.fn().mockResolvedValue(notice),
            guardSql: vi.fn().mockResolvedValue({ allowed: false }),
        });
        const { result } = renderHook(() => useResultPanelSaveFlow(deps));

        let saved: boolean | undefined;
        await act(async () => {
            saved = await result.current.saveWithoutReload();
        });

        expect(saved).toBe(false);
    });

    it('does not look for a notice when there is nothing to save', async () => {
        const deps = makeDeps({ generatePendingScript: () => '   ' });
        const { result } = renderHook(() => useResultPanelSaveFlow(deps));

        await act(async () => {
            await result.current.handleSaveRequest();
        });

        expect(deps.resolveDeleteNotice).not.toHaveBeenCalled();
        expect(deps.guardSql).not.toHaveBeenCalled();
    });
});
