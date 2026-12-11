// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import {
    buildEffectiveRules,
    buildLegacyBindingMirror,
    buildSystemRules,
    hasCrossCommandConflict,
    migrateLegacyBindingsToUserRules,
    sanitizeUserRules,
} from './shortcutRules';

describe('shortcutRules', () => {
    it('migrates legacy shortcuts map into explicit user rules (only non-default overrides)', () => {
        const migrated = migrateLegacyBindingsToUserRules({
            'editor.newTab': 'Ctrl+Alt+T',
            'layout.toggleSidebar': 'Ctrl+B',
        });
        const commands = migrated.map(rule => rule.commandId);
        expect(commands).toContain('editor.newTab');
        expect(commands).not.toContain('layout.toggleSidebar');
    });

    it('builds effective rules and legacy mirror from user overrides', () => {
        const userRules = sanitizeUserRules([
            {
                id: 'u1',
                commandId: 'editor.newTab',
                binding: 'ctrl+alt+t',
                when: '',
                order: 0,
            },
        ]);
        const effective = buildEffectiveRules(userRules);
        const mirror = buildLegacyBindingMirror(userRules);

        expect(effective.find(rule => rule.commandId === 'editor.newTab')?.source).toBe('user');
        expect(mirror['editor.newTab']).toBe('ctrl+alt+t');
    });

    it('never resurrects Ctrl+Tab/Ctrl+Shift+Tab as a user rule, even from a stale legacy map', () => {
        // editor.nextTab/prevTab used to default to these bindings; a prefs
        // blob saved before that default moved off them would otherwise read
        // as an "explicit override" forever and permanently re-break the MRU
        // switcher (Ctrl+Tab is consumed in the capture phase ahead of it).
        const migrated = migrateLegacyBindingsToUserRules({
            'editor.nextTab': 'Ctrl+Tab',
            'editor.prevTab': 'Ctrl+Shift+Tab',
        });
        expect(migrated).toHaveLength(0);

        const sanitized = sanitizeUserRules([
            { id: 'u1', commandId: 'editor.nextTab', binding: 'Ctrl+Tab', when: '', order: 0 },
        ]);
        expect(sanitized).toHaveLength(0);
    });

    it('detects cross-command conflict by normalized binding', () => {
        const rules = buildEffectiveRules(
            sanitizeUserRules([
                {
                    id: 'u1',
                    commandId: 'editor.newTab',
                    binding: 'Ctrl+Alt+T',
                    when: '',
                    order: 0,
                },
            ]),
        );
        expect(
            hasCrossCommandConflict(rules, {
                commandId: 'layout.toggleSidebar',
                binding: 'ctrl+alt+t',
            }),
        ).toBe('editor.newTab');
    });
});

describe('extraDefaultBindings (TABS mode)', () => {
    it('emits one system rule per extra binding, in addition to the primary one', () => {
        const rules = buildSystemRules().filter(rule => rule.commandId === 'tabs.focusPrev');
        // "h" (primary) and "ArrowLeft" (extra) — see shortcutRegistry.ts.
        expect(rules.map(rule => rule.binding)).toEqual(['h', 'arrowleft']);
        expect(rules.map(rule => rule.when)).toEqual([
            'vimMode && tabStripFocus && !inputFocus',
            'tabStripFocus && !inputFocus',
        ]);
    });

    it('a user override on the command replaces every one of its system rules at once, not per extra binding', () => {
        const userRules = sanitizeUserRules([
            {
                id: 'u1',
                commandId: 'tabs.focusPrev',
                binding: 'Ctrl+Alt+Left',
                when: '',
                order: 0,
            },
        ]);
        const effective = buildEffectiveRules(userRules);
        const forCommand = effective.filter(rule => rule.commandId === 'tabs.focusPrev');
        // Exactly the one user rule — not duplicated once per system rule the
        // command used to emit (the bug this test guards against).
        expect(forCommand).toHaveLength(1);
        expect(forCommand[0].source).toBe('user');
        expect(forCommand[0].binding).toBe('ctrl+alt+arrowleft');
    });

    it('a command with no user override still surfaces every extra binding in the effective set', () => {
        const effective = buildEffectiveRules([]);
        const forCommand = effective.filter(rule => rule.commandId === 'tabs.focusNext');
        expect(forCommand.map(rule => rule.binding)).toEqual(['l', 'arrowright']);
    });
});
