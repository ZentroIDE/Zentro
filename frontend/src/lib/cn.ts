// SPDX-License-Identifier: GPL-3.0-only

import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// tailwind-merge only knows Tailwind's own size names, so it read our type
// roles (`text-label`, `text-small`, …) as text COLOURS and dropped them
// whenever a real colour followed: cn('text-label', 'text-primary') lost the
// size. Registering them as font sizes keeps both.
const twMerge = extendTailwindMerge({
    extend: {
        classGroups: {
            'font-size': [{ text: ['title', 'section', 'body', 'small', 'label', 'code'] }],
        },
    },
});

/**
 * Utility for constructing class name strings conditionally.
 * Combines clsx (conditional joining) with tailwind-merge (conflict resolution).
 *
 * Usage:
 *   cn('flex gap-2', isActive && 'text-success')
 *   cn('p-2', large ? 'p-4' : 'p-2')
 */
export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}
