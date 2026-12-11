// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useState } from 'react';
import type { FocusZoneId } from '../../lib/focusZoneRegistry';

/**
 * True while DOM focus sits inside the given focus zone's `data-zone`
 * element (see lib/focusZoneRegistry.ts). Derived from focusin/focusout
 * rather than stored in a Zustand store — it's pure UI-presence state with a
 * single consumer today (StatusBar's "-- TABS --" indicator), not something
 * other parts of the app need to react to.
 */
export function useZoneFocused(zoneId: FocusZoneId): boolean {
    const [focused, setFocused] = useState(false);

    useEffect(() => {
        const selector = `[data-zone="${zoneId}"]`;
        const check = () => {
            const active = document.activeElement;
            setFocused(Boolean(active && active !== document.body && active.closest(selector)));
        };
        check();
        document.addEventListener('focusin', check);
        document.addEventListener('focusout', check);
        return () => {
            document.removeEventListener('focusin', check);
            document.removeEventListener('focusout', check);
        };
    }, [zoneId]);

    return focused;
}
