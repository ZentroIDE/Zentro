// SPDX-License-Identifier: GPL-3.0-only

import { useState } from 'react';
import type { ContextSearchIntent, ProjectHubLaunchIntent } from '../lib/constants';
import type { CloseGuardReason } from '../features/app-runtime/useBeforeCloseGuard';

export interface AppDialogState {
    showForceQuitConfirm: boolean;
    setShowForceQuitConfirm: (open: boolean) => void;
    forceQuitReason: CloseGuardReason;
    setForceQuitReason: (reason: CloseGuardReason) => void;
    showProjectHub: boolean;
    setShowProjectHub: (open: boolean) => void;
    projectHubLaunchIntent: ProjectHubLaunchIntent | undefined;
    setProjectHubLaunchIntent: (intent: ProjectHubLaunchIntent | undefined) => void;
    contextSearchIntent: ContextSearchIntent | null;
    setContextSearchIntent: (intent: ContextSearchIntent | null) => void;
}

export function useAppDialogState(): AppDialogState {
    const [showForceQuitConfirm, setShowForceQuitConfirm] = useState(false);
    const [forceQuitReason, setForceQuitReason] = useState<CloseGuardReason>({
        jobsRunning: false,
        unsavedEdits: false,
    });
    const [showProjectHub, setShowProjectHub] = useState(false);
    const [projectHubLaunchIntent, setProjectHubLaunchIntent] = useState<
        ProjectHubLaunchIntent | undefined
    >(undefined);
    const [contextSearchIntent, setContextSearchIntent] = useState<ContextSearchIntent | null>(
        null,
    );

    return {
        showForceQuitConfirm,
        setShowForceQuitConfirm,
        forceQuitReason,
        setForceQuitReason,
        showProjectHub,
        setShowProjectHub,
        projectHubLaunchIntent,
        setProjectHubLaunchIntent,
        contextSearchIntent,
        setContextSearchIntent,
    };
}
