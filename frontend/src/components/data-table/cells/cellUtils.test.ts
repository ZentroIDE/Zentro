// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import { mergeDatetimeEditableValue, splitDatetimeEditableValue } from './cellUtils';

describe('editable value whitespace', () => {
    it('hands back text with its spaces and commits it unchanged', () => {
        const { editableValue, suffix } = splitDatetimeEditableValue('  hello  ');

        expect(editableValue).toBe('  hello  ');
        expect(mergeDatetimeEditableValue(editableValue, suffix)).toBe('  hello  ');
    });

    it('keeps text that only looks like a date as typed', () => {
        const text = ' 2026-10-23 18:50:48 ';

        const { editableValue, suffix } = splitDatetimeEditableValue(text);

        expect(mergeDatetimeEditableValue(editableValue, suffix)).toBe(text);
    });

    it('still re-attaches a timezone suffix to a timestamp', () => {
        const { editableValue, suffix } = splitDatetimeEditableValue('2026-10-23 18:50:48.2 +0700');

        expect(suffix).toBe('+0700');
        expect(mergeDatetimeEditableValue(editableValue, suffix)).toBe(
            '2026-10-23 18:50:48.2 +0700',
        );
    });
});
