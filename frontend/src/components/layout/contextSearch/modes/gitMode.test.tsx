// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Command } from '../../../ui';
import { gitMode } from './gitMode';

const checkoutSpy = vi.fn().mockResolvedValue(undefined);
const loadSpy = vi.fn().mockResolvedValue(undefined);

let mockGitState: Record<string, unknown>;

vi.mock('../../../../stores/gitBranchStore', () => ({
    useGitBranchStore: (selector: (state: Record<string, unknown>) => unknown) =>
        selector(mockGitState),
}));

let mockActiveProject: { storage_path?: string } | null;

vi.mock('../../../../stores/projectStore', () => ({
    useProjectStore: (selector: (state: Record<string, unknown>) => unknown) =>
        selector({ activeProject: mockActiveProject }),
}));

vi.mock('../../Toast', () => ({
    useToast: () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }),
}));

const renderGitResults = (query: string, onClose = vi.fn()) => {
    render(
        <Command shouldFilter={false}>
            <gitMode.Results query={query} onClose={onClose} />
        </Command>,
    );
    return onClose;
};

describe('gitMode', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockActiveProject = { storage_path: 'C:/repo' };
        mockGitState = {
            branch: 'main',
            branches: ['main', 'dev'],
            loading: false,
            busy: false,
            load: loadSpy,
            checkout: checkoutSpy,
            createBranch: vi.fn().mockResolvedValue('created'),
            createBranchFrom: vi.fn().mockResolvedValue('created'),
            checkoutDetached: vi.fn().mockResolvedValue(undefined),
        };
    });

    it('renders action rows and the branch list with a current badge', () => {
        renderGitResults('');

        expect(screen.getByText('Create new branch...')).toBeInTheDocument();
        expect(screen.getByText(/Create new branch from/)).toBeInTheDocument();
        expect(screen.getByText('Checkout detached...')).toBeInTheDocument();
        expect(screen.getByText('main')).toBeInTheDocument();
        expect(screen.getByText('dev')).toBeInTheDocument();
        const badge = screen.getByText('current');
        expect(badge).toBeInTheDocument();
        // Regression guard: `text-[--interactive-primary]` is not a valid
        // Tailwind v4 arbitrary-value token (it needs the `text-(--x)` CSS
        // custom-property syntax) and silently fails to apply any color —
        // this was duplicated into both gitMode and envMode before they
        // shared PaletteItemBadge.
        expect(badge.className).toContain('text-(--interactive-text)');
        expect(badge.className).not.toContain('text-[--interactive-text]');
    });

    it('filters branches by the query', () => {
        renderGitResults('de');

        expect(screen.getByText('dev')).toBeInTheDocument();
        expect(screen.queryByText('main')).not.toBeInTheDocument();
    });

    it('checks out a branch on select and closes', async () => {
        const onClose = renderGitResults('');

        fireEvent.click(screen.getByText('dev'));

        await waitFor(() => expect(checkoutSpy).toHaveBeenCalledWith('dev'));
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it('shows an empty state without a git repository', () => {
        mockActiveProject = { storage_path: undefined };
        renderGitResults('');

        expect(screen.getByText('No git repository in this project.')).toBeInTheDocument();
        expect(screen.queryByText('Create new branch...')).not.toBeInTheDocument();
    });

    it('explains an empty-query disabled row by asking for a name', () => {
        renderGitResults('');
        expect(screen.getByText('Create new branch...').closest('[cmdk-item]')).toHaveAttribute(
            'title',
            'Type a branch name first',
        );
    });

    it('explains a busy disabled row by the operation in progress, not the empty-query reason', () => {
        mockGitState.busy = true;
        renderGitResults('feature-x');
        // Busy overrides every other cause, on every action row.
        for (const label of [
            'Create new branch...',
            /Create new branch from/,
            'Checkout detached...',
        ]) {
            expect(screen.getByText(label).closest('[cmdk-item]')).toHaveAttribute(
                'title',
                'A git operation is in progress',
            );
        }
    });
});
