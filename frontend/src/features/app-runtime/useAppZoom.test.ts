// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it, vi } from 'vitest';
import { applyAppZoom } from '../../stores/zoomStore';
import { blockNativeWheelZoom } from './useAppZoom';

const wheel = (init: WheelEventInit, target: Element) => {
    const event = new WheelEvent('wheel', { cancelable: true, bubbles: true, ...init });
    Object.defineProperty(event, 'target', { value: target });
    blockNativeWheelZoom(event);
    return event;
};

describe('blockNativeWheelZoom', () => {
    it('blocks ctrl+wheel outside the editor', () => {
        expect(wheel({ ctrlKey: true }, document.body).defaultPrevented).toBe(true);
    });

    it('leaves plain wheel scrolling alone', () => {
        expect(wheel({ ctrlKey: false }, document.body).defaultPrevented).toBe(false);
    });

    it('leaves ctrl+wheel over Monaco to the editor', () => {
        const editor = document.createElement('div');
        editor.className = 'monaco-editor';
        const inner = document.createElement('span');
        editor.appendChild(inner);
        expect(wheel({ ctrlKey: true }, inner).defaultPrevented).toBe(false);
    });
});

describe('applyAppZoom', () => {
    it('exposes --app-zoom while zoomed and clears it at 100%', () => {
        const root = document.createElement('div');
        root.id = 'root';
        document.body.appendChild(root);

        applyAppZoom(1.5);
        expect(root.style.getPropertyValue('--app-zoom')).toBe('1.5');

        applyAppZoom(1);
        expect(root.style.getPropertyValue('--app-zoom')).toBe('');
        root.remove();
    });

    it('zooms #root with CSS zoom (not a transform) and clears it at 100%', () => {
        const root = document.createElement('div');
        root.id = 'root';
        document.body.appendChild(root);
        // jsdom drops the `zoom` property, so assert the calls instead of the resulting style.
        const setProperty = vi.spyOn(root.style, 'setProperty');
        const removeProperty = vi.spyOn(root.style, 'removeProperty');

        applyAppZoom(1.3);
        expect(setProperty).toHaveBeenCalledWith('zoom', '1.3');
        expect(root.style.transform).toBe('');

        applyAppZoom(1);
        expect(removeProperty).toHaveBeenCalledWith('zoom');
        root.remove();
    });
});
