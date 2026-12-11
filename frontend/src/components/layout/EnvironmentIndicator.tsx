// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { getEnvironmentSafetyClasses } from '../../lib/projects';
import { useEnvironmentIndicatorStore } from '../../stores/environmentIndicatorStore';

interface EnvironmentIndicatorProps {
    environmentKey?: string | null;
}

/**
 * Environment cue for staging/production, drawn around the whole window. A
 * pointer-events-none overlay rather than a border on a parent: panels paint
 * opaque backgrounds that would hide an inset shadow. Must be rendered inside a
 * `relative` host that spans the window.
 */
export const EnvironmentIndicator: React.FC<EnvironmentIndicatorProps> = ({ environmentKey }) => {
    const style = useEnvironmentIndicatorStore(state => state.style);
    const safety = getEnvironmentSafetyClasses(environmentKey);
    if (!safety) return null;

    const isGlow = style === 'glow';
    // Nothing lies beyond the window edge, so the glow bleeds inward from it.
    const boxShadow = isGlow
        ? `inset 0 0 28px 0 ${safety.glowColor}`
        : `inset 0 0 0 4px ${safety.ringColor}`;

    return (
        <div
            aria-hidden='true'
            data-testid='environment-indicator'
            data-style={style}
            className='pointer-events-none absolute inset-0'
            style={{ zIndex: 'var(--layer-panel-overlay)', boxShadow }}
        />
    );
};
