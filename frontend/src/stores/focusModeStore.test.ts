// SPDX-License-Identifier: GPL-3.0-only

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_FOCUS_MODE_OPTIONS, useFocusChrome, useFocusModeStore } from './focusModeStore';
import { useSettingsStore } from './settingsStore';

describe('useFocusChrome', () => {
    beforeEach(() => {
        useFocusModeStore.setState({ ...DEFAULT_FOCUS_MODE_OPTIONS });
        useSettingsStore.setState({ editorFocusMode: false });
    });

    it('hides nothing outside Focus Mode', () => {
        const { result } = renderHook(() => useFocusChrome());

        expect(result.current).toEqual({
            hideEditorToolbar: false,
            hideStatusBar: false,
            hideToolbarLeft: false,
            hideToolbarRight: false,
            showLineNumbers: true,
            tabsMode: 'multiple',
        });
    });

    it('applies the options while Focus Mode is on', () => {
        const { result } = renderHook(() => useFocusChrome());

        act(() => {
            useSettingsStore.setState({ editorFocusMode: true });
            useFocusModeStore.getState().setOption('showLineNumbers', false);
            useFocusModeStore.getState().setOption('showTabs', 'none');
        });

        expect(result.current.hideStatusBar).toBe(true);
        expect(result.current.hideToolbarLeft).toBe(true);
        expect(result.current.showLineNumbers).toBe(false);
        expect(result.current.tabsMode).toBe('none');
    });
});
