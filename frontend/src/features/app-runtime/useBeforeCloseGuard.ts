// SPDX-License-Identifier: GPL-3.0-only

import { useEffect } from 'react';
import { EventsOn } from '../../../wailsjs/runtime/runtime';
import { useEditorStore } from '../../stores/editorStore';
import { selectRunningJobCount, useActivityStore } from '../../stores/activityStore';
import { hasAnyDirtyResult } from '../editor/resultPanel/guardTabResultLeave';
import { forceQuitWithAutosave } from './forceQuitWithAutosave';

/** Why force-quit needs confirmation first — drives the dialog's wording. */
export interface CloseGuardReason {
    /** A query tab mid-stream or an Activity-panel job — force-quit kills it. */
    jobsRunning: boolean;
    /** A Data tab holds draft rows, edited cells or pending deletes — never
     *  autosaved, so force-quit would drop them with no way back. */
    unsavedEdits: boolean;
}

export function useBeforeCloseGuard(onRequireConfirm: (reason: CloseGuardReason) => void) {
    useEffect(() => {
        const off = EventsOn('app:before-close', () => {
            const jobsRunning =
                useEditorStore.getState().groups.some(g => g.tabs.some(t => t.isRunning)) ||
                selectRunningJobCount(useActivityStore.getState()) > 0;
            const unsavedEdits = hasAnyDirtyResult();
            if (!jobsRunning && !unsavedEdits) {
                forceQuitWithAutosave().catch(() => {});
                return;
            }
            onRequireConfirm({ jobsRunning, unsavedEdits });
        });
        return () => {
            if (typeof off === 'function') off();
        };
    }, [onRequireConfirm]);
}
