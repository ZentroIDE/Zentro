// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { Minus, Plus } from 'lucide-react';

import type { SCFileStatus } from '../../../platform/app-api/types';
import { Button } from '../../ui';
import { interactiveSelected } from '../../ui/contract';
import { cn } from '../../../lib/cn';

const STATUS_ICON: Record<string, { label: string; className: string }> = {
    added: { label: 'A', className: 'text-success' },
    deleted: { label: 'D', className: 'text-destructive' },
    modified: { label: 'M', className: 'text-warning' },
    untracked: { label: '?', className: 'text-muted-foreground' },
};

function FileStatusBadge({ status }: { status: string }) {
    const meta = STATUS_ICON[status] ?? {
        label: '?',
        className: 'text-muted-foreground',
    };
    return (
        <span className={cn('shrink-0 text-label font-bold', meta.className)}>{meta.label}</span>
    );
}

// One changed file: the name opens the diff (double-click opens the file's
// query); the stage / unstage action is a sibling button, not nested in a
// clickable row. The action shows on hover or when focus is inside the row.
function ChangeRow({
    file,
    selected,
    onOpen,
    onOpenQuery,
    actionLabel,
    actionIcon,
    onAction,
    getDisplayFileName,
}: {
    file: SCFileStatus;
    selected: boolean;
    onOpen: () => void;
    onOpenQuery: () => void;
    actionLabel: string;
    actionIcon: React.ReactNode;
    onAction: () => void;
    getDisplayFileName: (path: string) => string;
}) {
    return (
        <div
            className={cn(
                'group flex h-7 w-full items-center gap-1.5 rounded-md bg-transparent px-1.5 text-small! text-foreground transition-colors duration-fast hover:bg-(--state-hover-bg)',
                selected && interactiveSelected,
            )}
        >
            <Button
                type='button'
                variant='ghost'
                className='h-7 min-w-0 flex-1 justify-start gap-1.5 px-0 text-left'
                title={file.path}
                onClick={onOpen}
                onDoubleClick={onOpenQuery}
            >
                <FileStatusBadge status={file.status} />
                <span className='flex-1 truncate text-label text-foreground'>
                    {getDisplayFileName(file.path)}
                </span>
            </Button>
            <Button
                type='button'
                variant='ghost'
                size='icon'
                title={actionLabel}
                aria-label={actionLabel}
                className='h-7 w-7 p-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 text-muted-foreground ui-interactive-surface'
                onClick={onAction}
            >
                {actionIcon}
            </Button>
        </div>
    );
}

interface SourceControlChangesViewProps {
    loading: boolean;
    staged: SCFileStatus[];
    unstaged: SCFileStatus[];
    selectedFileKey: string | null;
    onStage: (path: string) => void;
    onUnstage: (path: string) => void;
    onStageAll: () => void;
    onOpenWorkingDiff: (file: SCFileStatus, stagedView: boolean) => void;
    onOpenFileQuery: (file: SCFileStatus, stagedView: boolean) => void;
    getDisplayFileName: (path: string) => string;
}

/**
 * Changes tab of the SourceControlPanel. Renders the staged file list +
 * unstaged file list. Each entry: click opens the diff, double-click opens
 * the raw file in a new query tab, hover reveals stage/unstage button.
 *
 * Purely presentational. State (loading, file lists) and mutation handlers
 * are passed in from the parent so this can be tested in isolation.
 */
export const SourceControlChangesView: React.FC<SourceControlChangesViewProps> = ({
    loading,
    staged,
    unstaged,
    selectedFileKey,
    onStage,
    onUnstage,
    onStageAll,
    onOpenWorkingDiff,
    onOpenFileQuery,
    getDisplayFileName,
}) => {
    return (
        <div>
            <div className='px-2.5 py-1 flex items-center justify-between'>
                <span className='text-label font-semibold text-muted-foreground uppercase tracking-wide'>
                    Staged ({staged.length})
                </span>
                {unstaged.length > 0 && (
                    <Button
                        type='button'
                        variant='ghost'
                        size='default'
                        className='text-label text-muted-foreground ui-interactive-surface flex items-center gap-0.5'
                        title='Stage all'
                        onClick={() => onStageAll()}
                    >
                        <Plus size={10} /> All
                    </Button>
                )}
            </div>
            {staged.length === 0 ? (
                <div className='px-3 py-1 text-label text-muted-foreground'>No staged changes.</div>
            ) : (
                staged.map(f => (
                    <ChangeRow
                        key={f.path}
                        file={f}
                        selected={selectedFileKey === `wip:staged:${f.path}`}
                        onOpen={() => onOpenWorkingDiff(f, true)}
                        onOpenQuery={() => onOpenFileQuery(f, true)}
                        actionLabel={`Unstage ${f.path}`}
                        actionIcon={<Minus size={11} />}
                        onAction={() => onUnstage(f.path)}
                        getDisplayFileName={getDisplayFileName}
                    />
                ))
            )}

            <div className='border-t border-border/30 mt-1' />

            <div className='px-2.5 py-1'>
                <span className='text-label font-semibold text-muted-foreground uppercase tracking-wide'>
                    Unstaged ({unstaged.length})
                </span>
            </div>
            {unstaged.length === 0 ? (
                <div className='px-3 py-1 text-label text-muted-foreground'>
                    No unstaged changes.
                </div>
            ) : (
                unstaged.map(f => (
                    <ChangeRow
                        key={f.path}
                        file={f}
                        selected={selectedFileKey === `wip:unstaged:${f.path}`}
                        onOpen={() => onOpenWorkingDiff(f, false)}
                        onOpenQuery={() => onOpenFileQuery(f, false)}
                        actionLabel={`Stage ${f.path}`}
                        actionIcon={<Plus size={11} />}
                        onAction={() => onStage(f.path)}
                        getDisplayFileName={getDisplayFileName}
                    />
                ))
            )}

            {staged.length === 0 && unstaged.length === 0 && !loading && (
                <div className='flex justify-center py-4 text-label text-muted-foreground'>
                    Working tree clean.
                </div>
            )}
        </div>
    );
};
