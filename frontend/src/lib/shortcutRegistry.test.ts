// SPDX-License-Identifier: GPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    type CommandId,
    eventToKeyToken,
    getCommandById,
    getCommandRegistry,
    getDefaultShortcutMap,
    normalizeBinding,
    registerCommandContribution,
} from './shortcutRegistry';
import { useEditorStore } from '../stores/editorStore';
import { TAB_TYPE } from './constants';
import type { TabGroup } from '../stores/editor/types';

describe('shortcutRegistry contributions', () => {
    it('registers and unregisters command contributions', () => {
        const commandId: CommandId = 'ext.test.command';
        const contribution = {
            id: commandId,
            label: 'Test Contribution',
            category: 'App' as const,
            defaultBinding: 'Ctrl+Alt+Y',
            action: () => undefined,
        };

        const unregister = registerCommandContribution(contribution);
        expect(getCommandById(commandId)?.label).toBe('Test Contribution');
        expect(getCommandRegistry().some(item => item.id === commandId)).toBe(true);
        expect(getDefaultShortcutMap()[commandId]).toBe('Ctrl+Alt+Y');

        unregister();
        expect(getCommandById(commandId)).toBeUndefined();
    });

    it('normalizes modifier ordering before primary key while preserving chord sequence', () => {
        expect(normalizeBinding('alt+ctrl+e')).toBe('ctrl+alt+e');
        expect(normalizeBinding('shift+e+ctrl')).toBe('ctrl+shift+e');
        expect(normalizeBinding('ctrl+k ctrl+b')).toBe('ctrl+k ctrl+b');
    });

    it('emits key token with modifier-first ordering', () => {
        const event = new KeyboardEvent('keydown', {
            key: 'E',
            ctrlKey: true,
            shiftKey: true,
            altKey: true,
        });
        expect(eventToKeyToken(event)).toBe('ctrl+shift+alt+e');
    });

    it('falls back to the physical key (e.code) when Alt is held, since macOS remaps e.key to a dead-key/accented character for Option combos', () => {
        const macOptionE = new KeyboardEvent('keydown', {
            key: '´', // what macOS actually reports for Option+E (acute accent dead key)
            code: 'KeyE',
            altKey: true,
        });
        expect(eventToKeyToken(macOptionE)).toBe('alt+e');

        const macCtrlOptionB = new KeyboardEvent('keydown', {
            key: '∫', // macOS reports the integral sign for Option+B
            code: 'KeyB',
            ctrlKey: true,
            altKey: true,
        });
        expect(eventToKeyToken(macCtrlOptionB)).toBe('ctrl+alt+b');
    });
});

describe('assistant question shortcuts', () => {
    it('registers Alt+Up and Alt+Down, limited to focus inside the assistant', () => {
        const previous = getCommandById('assistant.previousQuestion');
        const next = getCommandById('assistant.nextQuestion');
        expect(previous?.defaultBinding).toBe('Alt+ArrowUp');
        expect(next?.defaultBinding).toBe('Alt+ArrowDown');
        // Alt+Up also moves a line in the SQL editor, so these only apply
        // where the assistant has focus.
        expect(previous?.defaultWhen).toBe('assistantFocus');
        expect(next?.defaultWhen).toBe('assistantFocus');
    });
});

describe('arrow key bindings', () => {
    it('match what a key event reports, whichever way the binding is written', () => {
        const press = (key: string, code: string) =>
            eventToKeyToken(new KeyboardEvent('keydown', { key, code, altKey: true }));
        expect(press('ArrowUp', 'ArrowUp')).toBe(normalizeBinding('Alt+ArrowUp'));
        expect(press('ArrowDown', 'ArrowDown')).toBe(normalizeBinding('Alt+Down'));
        expect(normalizeBinding('Alt+Up')).toBe(normalizeBinding('Alt+ArrowUp'));
    });

    it('the assistant shortcuts are reachable by a real Alt+Up key event', () => {
        const token = eventToKeyToken(
            new KeyboardEvent('keydown', { key: 'ArrowUp', code: 'ArrowUp', altKey: true }),
        );
        const command = getCommandById('assistant.previousQuestion');
        expect(normalizeBinding(command?.defaultBinding ?? '')).toBe(token);
    });
});

describe('tab shortcuts', () => {
    it('leaves Ctrl+Tab to the most-recently-used tab switcher', () => {
        // A global rule on Ctrl+Tab is consumed in the capture phase, before the
        // switcher's own listener, and degrades it to left-to-right cycling.
        for (const command of getCommandRegistry()) {
            const binding = normalizeBinding(command.defaultBinding);
            expect(binding, command.id).not.toBe('ctrl+tab');
            expect(binding, command.id).not.toBe('ctrl+shift+tab');
        }
    });

    it('binds next/previous tab to Ctrl+PageDown / Ctrl+PageUp', () => {
        const press = (key: string) =>
            eventToKeyToken(new KeyboardEvent('keydown', { key, code: key, ctrlKey: true }));
        expect(normalizeBinding(getCommandById('editor.nextTab')?.defaultBinding ?? '')).toBe(
            press('PageDown'),
        );
        expect(normalizeBinding(getCommandById('editor.prevTab')?.defaultBinding ?? '')).toBe(
            press('PageUp'),
        );
    });
});

describe('TABS mode key tokens', () => {
    // Several TABS-mode bindings are written with a symbol that requires
    // Shift on a US layout ($ < > ?). e.key already reports the shifted
    // character directly (unlike Alt, Shift doesn't need the e.code
    // fallback), so the binding string and the real key event must token-
    // match without any extra normalization — this guards that assumption.
    const press = (key: string, modifiers: Partial<KeyboardEventInit> = {}) =>
        eventToKeyToken(new KeyboardEvent('keydown', { key, ...modifiers }));

    it('matches Shift+$, Shift+<, Shift+> and Shift+? as reported by a real key event', () => {
        expect(press('$', { shiftKey: true })).toBe(normalizeBinding('Shift+$'));
        expect(press('<', { shiftKey: true })).toBe(normalizeBinding('Shift+<'));
        expect(press('>', { shiftKey: true })).toBe(normalizeBinding('Shift+>'));
        expect(press('?', { shiftKey: true })).toBe(normalizeBinding('Shift+?'));
    });

    it('matches Shift+H / Shift+L regardless of how the binding capitalizes the letter', () => {
        expect(press('H', { shiftKey: true })).toBe(normalizeBinding('Shift+H'));
        expect(press('L', { shiftKey: true })).toBe(normalizeBinding('Shift+L'));
    });

    it('matches the "g 0" and "g Shift+$" chords token by token', () => {
        expect(press('g')).toBe(normalizeBinding('g 0').split(' ')[0]);
        expect(press('0')).toBe(normalizeBinding('g 0').split(' ')[1]);
        expect(press('$', { shiftKey: true })).toBe(normalizeBinding('g Shift+$').split(' ')[1]);
    });

    it('every TABS-mode extra binding is scoped to the tab strip and excludes input focus', () => {
        const scopedIds = [
            'tabs.focusPrev',
            'tabs.focusNext',
            'tabs.first',
            'tabs.last',
            'tabs.moveFirst',
            'tabs.moveLast',
            'tabs.moveToPrevGroup',
            'tabs.moveToNextGroup',
            'editor.renameActiveTab',
            'tabs.showCheatsheet',
        ] as const;
        for (const id of scopedIds) {
            const command = getCommandById(id);
            expect(command?.defaultWhen, id).toBe('vimMode && tabStripFocus && !inputFocus');
        }
        for (const extra of getCommandById('editor.moveTabLeft')?.extraDefaultBindings ?? []) {
            expect(extra.when).toMatch(/^(vimMode && )?tabStripFocus && !inputFocus$/);
        }
        for (const extra of getCommandById('editor.focusEditor')?.extraDefaultBindings ?? []) {
            expect(extra.when).toMatch(/^(vimMode && )?tabStripFocus && !inputFocus$/);
        }
        for (const extra of getCommandById('editor.closeTab')?.extraDefaultBindings ?? []) {
            expect(extra.when).toMatch(/^(vimMode && )?tabStripFocus && !inputFocus$/);
        }
    });
});

describe('TABS mode move/focus commands', () => {
    function tab(id: string) {
        return { id, name: id, query: '', isRunning: false, type: TAB_TYPE.QUERY };
    }

    function seedGroups(groups: TabGroup[], activeGroupId: string) {
        useEditorStore.setState({
            projectSessions: { __default__: { groups, activeGroupId } },
            activeProjectId: '__default__',
            groups,
            activeGroupId,
        });
    }

    function activeGroup() {
        const state = useEditorStore.getState();
        return state.groups.find(g => g.id === state.activeGroupId)!;
    }

    beforeEach(() => {
        // tabs.moveToNextGroup's split-fallback path calls splitGroup(),
        // which derives the new group's id from crypto.randomUUID() — not
        // provided by the jsdom test environment.
        vi.stubGlobal('crypto', { randomUUID: vi.fn(() => 'group-2') });
        seedGroups(
            [{ id: 'group-1', tabs: [tab('a'), tab('b'), tab('c')], activeTabId: 'b' }],
            'group-1',
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        useEditorStore.setState({
            projectSessions: {},
            activeProjectId: null,
            groups: [{ id: 'group-1', tabs: [], activeTabId: null }],
            activeGroupId: 'group-1',
        });
    });

    it('editor.moveTabLeft / editor.moveTabRight reorder within the group and stop at the edges', () => {
        getCommandById('editor.moveTabRight')?.action();
        expect(activeGroup().tabs.map(t => t.id)).toEqual(['a', 'c', 'b']);

        getCommandById('editor.moveTabRight')?.action();
        // "b" is now last — moving right again is a no-op, no wrap-around.
        expect(activeGroup().tabs.map(t => t.id)).toEqual(['a', 'c', 'b']);

        getCommandById('editor.moveTabLeft')?.action();
        getCommandById('editor.moveTabLeft')?.action();
        expect(activeGroup().tabs.map(t => t.id)).toEqual(['b', 'a', 'c']);
        getCommandById('editor.moveTabLeft')?.action();
        // "b" is now first — moving left again is a no-op.
        expect(activeGroup().tabs.map(t => t.id)).toEqual(['b', 'a', 'c']);
    });

    it('tabs.first and tabs.last focus the ends without reordering', () => {
        getCommandById('tabs.first')?.action();
        expect(activeGroup().activeTabId).toBe('a');
        expect(activeGroup().tabs.map(t => t.id)).toEqual(['a', 'b', 'c']);

        getCommandById('tabs.last')?.action();
        expect(activeGroup().activeTabId).toBe('c');
        expect(activeGroup().tabs.map(t => t.id)).toEqual(['a', 'b', 'c']);
    });

    it('tabs.moveFirst and tabs.moveLast move the active tab to the ends', () => {
        getCommandById('tabs.moveFirst')?.action();
        expect(activeGroup().tabs.map(t => t.id)).toEqual(['b', 'a', 'c']);

        getCommandById('tabs.moveLast')?.action();
        expect(activeGroup().tabs.map(t => t.id)).toEqual(['a', 'c', 'b']);
    });

    it('tabs.moveToNextGroup moves the active tab into the adjacent group and follows it there', () => {
        seedGroups(
            [
                { id: 'group-1', tabs: [tab('a'), tab('b')], activeTabId: 'b' },
                { id: 'group-2', tabs: [tab('x')], activeTabId: 'x' },
            ],
            'group-1',
        );

        getCommandById('tabs.moveToNextGroup')?.action();

        const state = useEditorStore.getState();
        expect(state.activeGroupId).toBe('group-2');
        expect(state.groups.find(g => g.id === 'group-1')?.tabs.map(t => t.id)).toEqual(['a']);
        expect(state.groups.find(g => g.id === 'group-2')?.tabs.map(t => t.id)).toEqual(['x', 'b']);
        expect(state.groups.find(g => g.id === 'group-2')?.activeTabId).toBe('b');
    });

    it('tabs.moveToNextGroup splits a new group to the right when there is none', () => {
        getCommandById('tabs.moveToNextGroup')?.action();

        const state = useEditorStore.getState();
        expect(state.groups).toHaveLength(2);
        expect(state.groups[0].tabs.map(t => t.id)).toEqual(['a', 'c']);
        expect(state.groups[1].tabs.map(t => t.id)).toEqual(['b']);
        expect(state.activeGroupId).toBe(state.groups[1].id);
    });

    it('tabs.moveToPrevGroup is a no-op with only one group (splitGroup never inserts to the left)', () => {
        getCommandById('tabs.moveToPrevGroup')?.action();
        const state = useEditorStore.getState();
        expect(state.groups).toHaveLength(1);
        expect(state.groups[0].tabs.map(t => t.id)).toEqual(['a', 'b', 'c']);
    });

    it('editor.renameActiveTab emits RENAME_TAB for the active tab', () => {
        const seen: string[] = [];
        const handler = (event: Event) => seen.push((event as CustomEvent<string>).detail);
        window.addEventListener('zentro:rename-tab', handler);
        try {
            getCommandById('editor.renameActiveTab')?.action();
            expect(seen).toEqual(['b']);
        } finally {
            window.removeEventListener('zentro:rename-tab', handler);
        }
    });
});
