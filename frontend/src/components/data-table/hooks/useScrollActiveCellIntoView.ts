// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';

/**
 * Keep the active cell in view after keyboard navigation. Plain `scrollIntoView`
 * would slide the cell under the sticky header and index column, so bound the
 * visible area by those instead.
 */
export function useScrollActiveCellIntoView(
    parentRef: React.RefObject<HTMLDivElement>,
    activeCellKey: string | null,
) {
    React.useEffect(() => {
        const scrollEl = parentRef.current;
        if (!scrollEl || !activeCellKey) return;
        const cellEl = scrollEl.querySelector('.rt-cell-active')?.closest('td');
        if (!cellEl) return;

        // getBoundingClientRect reports zoomed pixels under app zoom while client*/offset*/scroll*
        // are CSS px. Measure in zoomed pixels and convert the scroll deltas back.
        const viewport = scrollEl.getBoundingClientRect();
        const zoom = scrollEl.offsetHeight > 0 ? viewport.height / scrollEl.offsetHeight : 1;
        const rect = cellEl.getBoundingClientRect();
        const headerHeight = scrollEl.querySelector('thead')?.getBoundingClientRect().height ?? 0;
        const indexWidth =
            (scrollEl.querySelector<HTMLElement>('td.rt-index-sticky')?.offsetWidth ?? 0) * zoom;
        const minTop = viewport.top + headerHeight;
        const maxBottom = viewport.top + scrollEl.clientHeight * zoom;
        const minLeft = viewport.left + indexWidth;
        const maxRight = viewport.left + scrollEl.clientWidth * zoom;

        if (rect.top < minTop) scrollEl.scrollTop -= (minTop - rect.top) / zoom;
        else if (rect.bottom > maxBottom) scrollEl.scrollTop += (rect.bottom - maxBottom) / zoom;
        if (rect.left < minLeft) scrollEl.scrollLeft -= (minLeft - rect.left) / zoom;
        else if (rect.right > maxRight) scrollEl.scrollLeft += (rect.right - maxRight) / zoom;
    }, [activeCellKey, parentRef]);
}
