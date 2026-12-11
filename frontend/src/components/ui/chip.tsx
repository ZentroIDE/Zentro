// SPDX-License-Identifier: GPL-3.0-only

import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { BUTTON_FOCUS_CLASS, interactiveSelectable, interactiveSelected } from './contract';

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    selected?: boolean;
    onRemove?: () => void;
    removeLabel?: string;
}

/**
 * The only place a pill shape (`rounded-full`) belongs on an action, per
 * docs/rules/ui-patterns.md — a filter chip, a toggle chip, a removable tag.
 * Not a general-purpose rounded button; use `Button` for that, even with a
 * `size='icon'` round look nothing here provides. A status/count pill that
 * isn't interactive is a `Badge`, not a `Chip`.
 */
const Chip = React.forwardRef<HTMLButtonElement, ChipProps>(
    ({ selected, onRemove, removeLabel, className, children, type = 'button', ...props }, ref) => (
        <button
            ref={ref}
            type={type}
            aria-pressed={selected}
            // The remove control inside is not focusable (it would nest a
            // button in a button), so the keyboard removes the chip from here.
            aria-keyshortcuts={onRemove ? 'Delete Backspace' : undefined}
            className={cn(
                'inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-small transition-colors select-none',
                selected ? interactiveSelected : interactiveSelectable,
                selected ? 'border-(--state-selected-border)' : 'border-border',
                BUTTON_FOCUS_CLASS,
                className,
            )}
            {...props}
            onKeyDown={event => {
                props.onKeyDown?.(event);
                if (onRemove && (event.key === 'Delete' || event.key === 'Backspace')) {
                    event.preventDefault();
                    onRemove();
                }
            }}
        >
            {children}
            {onRemove && (
                <span
                    role='button'
                    tabIndex={-1}
                    aria-label={removeLabel ?? 'Remove'}
                    title={removeLabel ?? 'Remove'}
                    className='-mr-1 flex size-4 shrink-0 items-center justify-center rounded-full opacity-70 hover:opacity-100'
                    onClick={event => {
                        event.stopPropagation();
                        onRemove();
                    }}
                >
                    <X size={10} />
                </span>
            )}
        </button>
    ),
);
Chip.displayName = 'Chip';

export { Chip };
