// SPDX-License-Identifier: GPL-3.0-only

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

// The variant paints the bubble-content child, so the wrapper keeps its
// layout and the colour follows whichever content element sits inside it.
const bubbleVariants = cva(
    'group/bubble relative flex w-fit max-w-[80%] min-w-0 flex-col gap-1 data-[align=end]:self-end',
    {
        variants: {
            variant: {
                default:
                    '*:data-[slot=bubble-content]:bg-primary *:data-[slot=bubble-content]:text-primary-foreground',
                muted: '*:data-[slot=bubble-content]:bg-muted',
                outline:
                    '*:data-[slot=bubble-content]:border-border *:data-[slot=bubble-content]:bg-background',
            },
        },
        defaultVariants: { variant: 'default' },
    },
);

type BubbleAlign = 'start' | 'end';

function Bubble({
    variant = 'default',
    align = 'start',
    className,
    ...props
}: React.ComponentProps<'div'> & VariantProps<typeof bubbleVariants> & { align?: BubbleAlign }) {
    return (
        <div
            data-slot='bubble'
            data-variant={variant}
            data-align={align}
            className={cn(bubbleVariants({ variant }), className)}
            {...props}
        />
    );
}

function BubbleContent({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            data-slot='bubble-content'
            className={cn(
                'w-fit max-w-full min-w-0 overflow-hidden rounded-md border border-transparent px-3 py-1.5 text-small leading-relaxed wrap-break-word group-data-[align=end]/bubble:self-end',
                className,
            )}
            {...props}
        />
    );
}

export { Bubble, BubbleContent };
