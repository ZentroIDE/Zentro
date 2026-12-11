// SPDX-License-Identifier: GPL-3.0-only

import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import {
    TAB_STRIP_BAR_CLASS,
    TAB_STRIP_ITEM_CLASS,
    TAB_STRIP_ITEM_ACTIVE_CLASS,
    TAB_STRIP_ITEM_INACTIVE_CLASS,
} from './contract';
import { Button } from './button';

/**
 * Shared "document tabs" primitive — things the user opens, closes, and
 * reorders: the editor, the result panel, terminal sessions. For switching
 * between a fixed set of views inside one panel, use `Tabs` instead (see
 * docs/rules/ui-patterns.md). Composes the `TAB_STRIP_*` recipe in
 * contract.ts; hand-rolling `role='tab'` markup outside this file is not
 * allowed (`ui-no-handrolled-tabs` in scripts/check-ui-patterns.mjs).
 */
const TabStrip = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
    ({ className, ...props }, ref) => (
        <div ref={ref} role='tablist' className={cn(TAB_STRIP_BAR_CLASS, className)} {...props} />
    ),
);
TabStrip.displayName = 'TabStrip';

/** The scrollable row of tabs inside a `TabStrip`. Trailing, non-scrolling
 *  actions (a "+" new-tab button, a toggle group) go as `TabStrip`'s own
 *  later children, outside this wrapper. */
const TabStripItems = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
    ({ className, ...props }, ref) => (
        <div
            ref={ref}
            className={cn(
                // No gap — tabs must sit edge-to-edge for the active tab's
                // inverted-corner shoulders (TAB_STRIP_ITEM_ACTIVE_CLASS) to
                // read as a continuous surface with the bar beside them.
                'flex h-full min-w-0 flex-1 items-stretch overflow-x-auto ui-scrollbar-hover',
                className,
            )}
            {...props}
        />
    ),
);
TabStripItems.displayName = 'TabStripItems';

export interface TabStripItemProps extends Omit<
    React.HTMLAttributes<HTMLDivElement>,
    'onClick' | 'onKeyDown'
> {
    active?: boolean;
    /** Activates the tab — wired to both click and Enter/Space, so callers
     *  don't re-implement keyboard activation per tab strip. A richer
     *  keyboard scheme layered on top (e.g. the editor tab strip's TABS
     *  mode, see shortcutRegistry.ts) can still intercept Enter earlier via
     *  the global shortcut dispatcher; this is just the sane default. */
    onActivate: () => void;
    /** Renders a trailing close button, visible on hover/focus. Omit for a
     *  tab that can't be closed (a toggle-only panel tab). */
    onClose?: () => void;
    closeLabel?: string;
    /** Rendered as `data-tab-id` — the lookup key TABS mode's keyboard
     *  commands use to move DOM focus after reordering (shortcutRegistry.ts). */
    tabId?: string;
}

const TabStripItem = React.forwardRef<HTMLDivElement, TabStripItemProps>(
    ({ active, onActivate, onClose, closeLabel, tabId, className, children, ...props }, ref) => (
        // `{...props}` first, then this primitive's own role/tabIndex/
        // onClick/onKeyDown: a caller composing in a drag library's own
        // props (dnd-kit's `attributes`/`listeners`, say — see TabBar.tsx)
        // can't accidentally stomp the tab semantics this component owns.
        <div
            {...props}
            ref={ref}
            data-tab-id={tabId}
            role='tab'
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={onActivate}
            onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                onActivate();
            }}
            className={cn(
                TAB_STRIP_ITEM_CLASS,
                active ? TAB_STRIP_ITEM_ACTIVE_CLASS : TAB_STRIP_ITEM_INACTIVE_CLASS,
                className,
            )}
        >
            {children}
            {onClose && (
                <Button
                    type='button'
                    variant='ghost'
                    size='micro'
                    className='h-5 w-5 shrink-0 p-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100'
                    aria-label={closeLabel ?? 'Close'}
                    title={closeLabel ?? 'Close'}
                    onClick={event => {
                        event.stopPropagation();
                        onClose();
                    }}
                    onPointerDown={event => event.stopPropagation()}
                    tabIndex={-1}
                >
                    <X size={10} />
                </Button>
            )}
        </div>
    ),
);
TabStripItem.displayName = 'TabStripItem';

export { TabStrip, TabStripItems, TabStripItem };
