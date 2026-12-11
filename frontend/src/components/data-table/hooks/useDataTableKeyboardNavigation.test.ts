// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';

import { resolveGridKeyIntent } from './useDataTableKeyboardNavigation';

const key = (
    k: string,
    mods: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey', boolean>> = {},
) =>
    resolveGridKeyIntent({
        key: k,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        ...mods,
    });

describe('resolveGridKeyIntent', () => {
    it('maps navigation keys, with shift extending and ctrl/meta jumping', () => {
        expect(key('ArrowDown')).toEqual({
            kind: 'move',
            key: 'ArrowDown',
            ctrl: false,
            extend: false,
        });
        expect(key('End', { shiftKey: true, metaKey: true })).toEqual({
            kind: 'move',
            key: 'End',
            ctrl: true,
            extend: true,
        });
    });

    it('maps Ctrl/Cmd+A to select-all', () => {
        expect(key('a', { ctrlKey: true })).toEqual({ kind: 'selectAll' });
        expect(key('A', { metaKey: true })).toEqual({ kind: 'selectAll' });
        expect(key('a')).toBeNull();
    });

    it('leaves Alt chords, Ctrl+PageUp/Down and unrelated keys alone', () => {
        expect(key('ArrowUp', { altKey: true })).toBeNull();
        expect(key('PageDown', { ctrlKey: true })).toBeNull();
        expect(key('Enter')).toBeNull();
    });
});
