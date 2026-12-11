// SPDX-License-Identifier: GPL-3.0-only

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { STORAGE_KEY } from '../lib/constants';

export type EnvironmentIndicatorStyle = 'ring' | 'glow';

interface EnvironmentIndicatorState {
    /** Ring is a hard outline; glow is a soft shadow that fades inward from the window edge. */
    style: EnvironmentIndicatorStyle;
    setStyle: (style: EnvironmentIndicatorStyle) => void;
}

export const useEnvironmentIndicatorStore = create<EnvironmentIndicatorState>()(
    persist(
        set => ({
            style: 'ring',
            setStyle: style => set({ style }),
        }),
        {
            name: STORAGE_KEY.ENVIRONMENT_INDICATOR,
            partialize: state => ({ style: state.style }),
        },
    ),
);
