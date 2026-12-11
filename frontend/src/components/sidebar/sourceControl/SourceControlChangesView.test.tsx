// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import type { SCFileStatus } from '../../../platform/app-api/types';
import { SourceControlChangesView } from './SourceControlChangesView';

const file: SCFileStatus = {
    path: 'src/app.sql',
    staged: false,
    status: 'M' as SCFileStatus['status'],
};

function renderView(overrides: Partial<Parameters<typeof SourceControlChangesView>[0]> = {}) {
    const props = {
        loading: false,
        staged: [],
        unstaged: [file],
        selectedFileKey: null,
        onStage: vi.fn(),
        onUnstage: vi.fn(),
        onStageAll: vi.fn(),
        onOpenWorkingDiff: vi.fn(),
        onOpenFileQuery: vi.fn(),
        getDisplayFileName: (p: string) => p.split('/').pop() ?? p,
        ...overrides,
    };
    render(<SourceControlChangesView {...props} />);
    return props;
}

describe('SourceControlChangesView rows', () => {
    it('stage button stages the file and does not open the diff', () => {
        const props = renderView();
        fireEvent.click(screen.getByRole('button', { name: `Stage ${file.path}` }));
        expect(props.onStage).toHaveBeenCalledWith(file.path);
        expect(props.onOpenWorkingDiff).not.toHaveBeenCalled();
    });

    it('the file name opens the working diff, and double-click opens its query', () => {
        const props = renderView();
        const name = screen.getByText('app.sql');
        fireEvent.click(name);
        expect(props.onOpenWorkingDiff).toHaveBeenCalledWith(file, false);
        fireEvent.doubleClick(name);
        expect(props.onOpenFileQuery).toHaveBeenCalledWith(file, false);
    });

    it('no row is a role="button" wrapper around another button', () => {
        renderView();
        const stage = screen.getByRole('button', { name: `Stage ${file.path}` });
        expect(stage.parentElement?.getAttribute('role')).toBeNull();
        expect(stage.closest('[role="button"]')).toBeNull();
    });
});
