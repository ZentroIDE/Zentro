// SPDX-License-Identifier: GPL-3.0-only

import * as React from 'react';
import { cn } from '@/lib/cn';

type MessageAlign = 'start' | 'end';

/** One turn of a conversation. `align='end'` is the person's own side. */
function Message({
    className,
    align = 'start',
    ...props
}: React.ComponentProps<'div'> & { align?: MessageAlign }) {
    return (
        <div
            data-slot='message'
            data-align={align}
            className={cn(
                'group/message relative flex w-full min-w-0 gap-2 text-small data-[align=end]:flex-row-reverse',
                className,
            )}
            {...props}
        />
    );
}

function MessageContent({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            data-slot='message-content'
            className={cn(
                'flex min-w-0 max-w-full flex-col gap-0.5 wrap-break-word group-data-[align=end]/message:items-end',
                className,
            )}
            {...props}
        />
    );
}

function MessageFooter({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            data-slot='message-footer'
            className={cn(
                'flex max-w-full min-w-0 items-center text-label text-muted-foreground group-data-[align=end]/message:justify-end',
                className,
            )}
            {...props}
        />
    );
}

export { Message, MessageContent, MessageFooter };
