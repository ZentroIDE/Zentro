// SPDX-License-Identifier: GPL-3.0-only

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { STORAGE_KEY } from '../lib/constants';

interface VimModeState {
    /** Opt-in: gates the single-letter Vim-style bindings (h/l, x, r, 1-9, ...)
     *  so plain typing is never hijacked by a focus zone. Arrow keys, Home/End,
     *  Enter and Esc keep working in every zone regardless. */
    enabled: boolean;
    setEnabled: (enabled: boolean) => void;
}

export const useVimModeStore = create<VimModeState>()(
    persist(
        set => ({
            enabled: false,
            setEnabled: enabled => set({ enabled }),
        }),
        {
            name: STORAGE_KEY.VIM_MODE,
            partialize: state => ({ enabled: state.enabled }),
        },
    ),
);
