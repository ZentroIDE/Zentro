// SPDX-License-Identifier: GPL-3.0-only

import { useEffect } from 'react';
import { applyAppZoom, useZoomStore } from '../../stores/zoomStore';

/** Ctrl+wheel zooms the webview natively; app zoom has Ctrl +/-/0 instead. Monaco
 *  keeps its own Ctrl+wheel (editor font size), so wheels over it are left alone. */
export function blockNativeWheelZoom(event: WheelEvent) {
    if (!event.ctrlKey) return;
    const target = event.target;
    if (target instanceof Element && target.closest('.monaco-editor')) return;
    event.preventDefault();
}

export function useAppZoom() {
    const zoomLevel = useZoomStore(state => state.zoomLevel);

    useEffect(() => {
        applyAppZoom(zoomLevel);
    }, [zoomLevel]);

    useEffect(() => {
        window.addEventListener('wheel', blockNativeWheelZoom, { passive: false });
        return () => window.removeEventListener('wheel', blockNativeWheelZoom);
    }, []);
}
