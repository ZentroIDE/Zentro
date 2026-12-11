// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';

import { Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui';
import type { CloseGuardReason } from '../../features/app-runtime/useBeforeCloseGuard';

interface ForceQuitConfirmProps {
    open: boolean;
    reason: CloseGuardReason;
    onCancel: () => void;
    onConfirm: () => void;
}

/**
 * Confirm dialog shown when the user closes the window while something would
 * be lost: a running editor query / Activity-panel job (export/import), or a
 * Data tab with unsaved edits that are never autosaved — see
 * useBeforeCloseGuard. Cancel keeps the app open; Confirm calls the supplied
 * `onConfirm` (typically `forceQuitWithAutosave`), which discards both.
 */
export const ForceQuitConfirm: React.FC<ForceQuitConfirmProps> = ({
    open,
    reason,
    onCancel,
    onConfirm,
}) => {
    const { jobsRunning, unsavedEdits } = reason;
    const title = jobsRunning ? 'Force Close Application' : 'Discard Unsaved Changes?';
    const confirmLabel = jobsRunning ? 'Force Close' : 'Discard & Quit';

    return (
        <Dialog open={open} onOpenChange={v => !v && onCancel()}>
            <DialogContent size='sm'>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                </DialogHeader>
                <div className='px-4 py-3 space-y-2'>
                    {jobsRunning && (
                        <div>
                            <p className='text-small'>
                                One or more queries or background jobs (export/import) are still
                                running.
                            </p>
                            <p className='text-label text-muted-foreground mt-1'>
                                Close now and stop everything in progress? Any export/import job
                                will be cancelled and its partial file discarded.
                            </p>
                        </div>
                    )}
                    {unsavedEdits && (
                        <p className='text-small font-medium text-destructive'>
                            One or more tabs have unsaved table data changes (new, edited or deleted
                            rows). Closing now will discard them.
                        </p>
                    )}
                </div>
                <DialogFooter>
                    <Button variant='ghost' onClick={onCancel}>
                        Cancel
                    </Button>
                    <Button variant='destructive' onClick={onConfirm}>
                        {confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
