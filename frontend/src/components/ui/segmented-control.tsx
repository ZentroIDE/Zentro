// SPDX-License-Identifier: GPL-3.0-only

import * as React from 'react';
import { cn } from '@/lib/cn';
import { BUTTON_FOCUS_CLASS } from './contract';

export interface SegmentedControlOption<T extends string> {
    value: T;
    label: React.ReactNode;
    disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
    options: SegmentedControlOption<T>[];
    value: T;
    onChange: (value: T) => void;
    className?: string;
    'aria-label': string;
}

/**
 * 2–4 mutually exclusive modes in one small control (Grid/JSON, Light/Dark)
 * — see docs/rules/ui-patterns.md. Not a tab strip (nothing here opens,
 * closes, or reorders) and not a radio group styled to look like one.
 */
function SegmentedControl<T extends string>({
    options,
    value,
    onChange,
    className,
    ...props
}: SegmentedControlProps<T>) {
    return (
        <div
            role='radiogroup'
            className={cn(
                'inline-flex h-7 shrink-0 items-center gap-0.5 rounded-full border border-border bg-muted/40 p-0.5',
                className,
            )}
            {...props}
        >
            {options.map(option => {
                const active = option.value === value;
                return (
                    <button
                        key={option.value}
                        type='button'
                        role='radio'
                        aria-checked={active}
                        disabled={option.disabled}
                        onClick={() => !option.disabled && onChange(option.value)}
                        className={cn(
                            'h-full cursor-pointer rounded-full px-2.5 text-small transition-colors select-none disabled:cursor-not-allowed disabled:opacity-50',
                            BUTTON_FOCUS_CLASS,
                            active
                                ? 'bg-(--tab-active-bg) text-(--interactive-text)'
                                : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}

export { SegmentedControl };
