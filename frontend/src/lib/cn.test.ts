// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
    it('keeps a type-role size when a text colour follows it', () => {
        expect(cn('text-label', 'text-primary')).toBe('text-label text-primary');
        expect(cn('text-muted-foreground', 'text-small')).toBe('text-muted-foreground text-small');
    });

    it('still lets a later size or colour replace an earlier one', () => {
        expect(cn('text-label', 'text-small')).toBe('text-small');
        expect(cn('text-[10px]', 'text-label')).toBe('text-label');
        expect(cn('text-muted-foreground', 'text-primary')).toBe('text-primary');
    });
});
