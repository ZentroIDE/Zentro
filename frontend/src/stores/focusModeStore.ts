// SPDX-License-Identifier: GPL-3.0-only

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { STORAGE_KEY } from '../lib/constants';
import { useSettingsStore } from './settingsStore';

export type FocusTabsMode = 'multiple' | 'single' | 'none';

/** What Focus Mode hides on top of the sidebars it already collapses. Only applies while
 *  `editorFocusMode` is on; see `useFocusChrome`. */
interface FocusModeOptions {
    showLineNumbers: boolean;
    hideEditorToolbar: boolean;
    hideStatusBar: boolean;
    hideToolbarLeft: boolean;
    hideToolbarRight: boolean;
    showTabs: FocusTabsMode;
}

interface FocusModeState extends FocusModeOptions {
    setOption: <K extends keyof FocusModeOptions>(key: K, value: FocusModeOptions[K]) => void;
}

export const DEFAULT_FOCUS_MODE_OPTIONS: FocusModeOptions = {
    showLineNumbers: true,
    hideEditorToolbar: true,
    hideStatusBar: true,
    hideToolbarLeft: true,
    hideToolbarRight: true,
    showTabs: 'multiple',
};

export const useFocusModeStore = create<FocusModeState>()(
    persist(
        set => ({
            ...DEFAULT_FOCUS_MODE_OPTIONS,
            setOption: (key, value) => set({ [key]: value } as Partial<FocusModeOptions>),
        }),
        { name: STORAGE_KEY.FOCUS_MODE_OPTIONS },
    ),
);

/** The effective chrome visibility: every flag is false outside Focus Mode. */
export function useFocusChrome() {
    const focusOn = useSettingsStore(state => state.editorFocusMode);
    const options = useFocusModeStore();
    return {
        hideEditorToolbar: focusOn && options.hideEditorToolbar,
        hideStatusBar: focusOn && options.hideStatusBar,
        hideToolbarLeft: focusOn && options.hideToolbarLeft,
        hideToolbarRight: focusOn && options.hideToolbarRight,
        showLineNumbers: !focusOn || options.showLineNumbers,
        tabsMode: focusOn ? options.showTabs : ('multiple' as FocusTabsMode),
    };
}
