// SPDX-License-Identifier: GPL-3.0-only

import { cn } from '@/lib/cn';

export type ComponentTone = 'default' | 'neutral' | 'success' | 'warning' | 'destructive' | 'info';
export type ComponentState = 'default' | 'loading' | 'error' | 'disabled';
export type ComponentDensity = 'compact' | 'comfortable' | 'spacious';

export type ControlSize = 'default' | 'micro';
export type LegacyControlSize = 'sm' | 'md';
export type ControlSizeInput = ControlSize | LegacyControlSize;
export type ButtonVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'link';
export type ButtonTone = 'default' | 'neutral' | 'success' | 'warning' | 'destructive' | 'info';

export const CONTROL_SIZE_CLASS: Record<ControlSize, string> = {
    default:
        '[height:var(--control-height-default)] [padding-left:var(--control-px-default)] [padding-right:var(--control-px-default)] ui-text-small font-normal leading-none',
    micro: '[height:var(--control-height-micro)] [padding-left:var(--control-px-micro)] [padding-right:var(--control-px-micro)] ui-text-small font-normal leading-none',
};

export const CLICKABLE_FOCUS_CLASS =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background';
export const BUTTON_FOCUS_CLASS =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--btn-focus-ring) focus-visible:ring-offset-1 focus-visible:ring-offset-background';
export const TEXT_ENTRY_FOCUS_CLASS =
    'focus-visible:outline-none focus-visible:border-(--interactive-text) focus-visible:ring-0 focus-visible:ring-offset-0';
export const interactiveSurface = 'ui-interactive-surface';
export const interactiveSelectable = 'ui-interactive-selectable';
export const interactiveSelected = 'ui-interactive-selected';
export const interactiveActive = 'ui-interactive-active';
export const interactiveIconAction = 'ui-interactive-icon-action';
export const interactiveDestructive = 'ui-interactive-destructive';
export const interactiveSuccess = 'ui-interactive-success';
export const interactiveInfo = 'ui-interactive-info';
export const interactiveGhostDestructive = 'ui-interactive-ghost-destructive';
export const interactiveGhostSuccess = 'ui-interactive-ghost-success';
export const interactiveGhostWarning = 'ui-interactive-ghost-warning';
export const interactiveGhostInfo = 'ui-interactive-ghost-info';
export const interactiveBadge = 'ui-interactive-badge';
export const interactiveReadOnly = 'ui-interactive-readonly';
export const interactiveTransparentHover = 'ui-interactive-transparent-hover';
export const interactiveTabTrigger = 'ui-interactive-tab-trigger';
export const interactiveMenuItem = 'ui-interactive-menu-item';
export const interactiveMenuItemDestructive = 'ui-interactive-menu-item-destructive';
/** Denser row sizing for menu items in compact contexts (toolbar/grid context menus). */
export const menuItemCompactClass = 'h-7 px-2 py-0 leading-none';
export const interactiveCommandItem = 'ui-interactive-command-item';
export const interactiveTableRow = 'ui-interactive-table-row';
export const interactiveGhostField = 'ui-interactive-ghost-field';
export const interactiveCheckedControl = 'ui-interactive-checked-control';
export const controlSurface = 'ui-control-surface';
export const controlEmphasis = 'ui-control-emphasis';
export const controlOutline = 'ui-control-outline';
export const controlGhost = 'ui-control-ghost';
export const controlDestructive = 'ui-control-destructive';
export const controlSuccess = 'ui-control-success';
export const controlWarning = 'ui-control-warning';
export const controlInfo = 'ui-control-info';
export const controlLink = 'ui-control-link';
export const buttonEmphasis = 'ui-btn-emphasis';
export const buttonSurface = 'ui-btn-surface';
export const buttonOutline = 'ui-btn-outline';
export const buttonGhost = 'ui-btn-ghost';
export const buttonLink = 'ui-btn-link';
export const buttonDestructive = 'ui-btn-destructive';

/**
 * Editor-style ("connected") document tab strip: tabs sit edge-to-edge (no
 * gap — needed for the corner trick below to read as one continuous
 * surface) on a `--tab-bar-bg` bar; inactive ones are dimmed, the active
 * one goes full opacity and picks up `--tab-active-bg` (just `--card`),
 * fusing it into the content surface below — the VS Code "connected tab"
 * look. Every tab is top-rounded only (no bottom radius, no gap under the
 * active one via `-mb-px`) so the active tab reads as part of the surface
 * below it rather than a floating pill. Consumed through the
 * `TabStrip`/`TabStripItem` primitives (components/ui/tab-strip.tsx);
 * don't reconstruct this bar with raw `role='tab'` markup (see
 * docs/rules/ui-patterns.md).
 */
export const TAB_STRIP_BAR_CLASS =
    'flex items-center bg-(--tab-bar-bg) h-7 shrink-0 overflow-hidden';
export const TAB_STRIP_ITEM_CLASS =
    'group relative flex items-center h-full gap-1 px-2 rounded-t-md cursor-pointer text-small! select-none whitespace-nowrap transition-colors mb-0 shrink-0';
// Hover only matters for inactive tabs — the active one already reads as
// "lit" and must stay put (no hover bg/shape flicker while it's selected).
// Inactive-hover rounds all 4 corners (vs. the resting top-only
// rounded-t-md) as a distinct "about to activate" affordance.
//
// Inactive tabs are dimmed with the secondary text colour, not with opacity:
// 40% opacity put the label at 2.1–2.7:1, and these are the names of open
// queries (WCAG 1.4.3 needs 4.5:1).
export const TAB_STRIP_ITEM_INACTIVE_CLASS =
    'text-muted-foreground hover:text-foreground hover:rounded-md hover:bg-(--state-hover-bg)';
// text-(--interactive-text), not text-primary/--interactive-primary: on
// Solarized Dark --interactive-primary is a dark navy meant for button FILLS
// with white text on top, not for text painted directly on --tab-active-bg —
// using it here made the active tab label blend into its own background.
//
// The ::before/::after pair draws the "inverted corner" shoulders where the
// active tab's square bottom corners meet the dimmed bar beside it: each is
// a tab-radius-sized box, flush to the tab's outer edge and its baseline,
// filled with a radial-gradient centered on the box's OUTER corner — inside
// that radius (most of the box, nearest the bar) reads as --tab-bar-bg,
// outside it (the sliver nearest the tab) reads as --tab-active-bg, so the
// active tab's own colour appears to flare outward in a concave arc instead
// of stopping at a hard 90° corner. z-10 keeps that flare painted over
// whichever neighbour tab happens to come later in DOM order.
export const TAB_STRIP_ITEM_ACTIVE_CLASS =
    "z-10 bg-(--tab-active-bg) text-(--interactive-text) -mb-px before:content-[''] before:absolute before:bottom-0 before:-left-1.5 before:size-1.5 before:[background:radial-gradient(circle_at_top_left,var(--tab-bar-bg)_6px,var(--tab-active-bg)_6px)] after:content-[''] after:absolute after:bottom-0 after:-right-1.5 after:size-1.5 after:[background:radial-gradient(circle_at_top_right,var(--tab-bar-bg)_6px,var(--tab-active-bg)_6px)]";

export const normalizeControlSize = (size?: ControlSizeInput): ControlSize => {
    if (!size) return 'default';
    if (size === 'micro') return 'micro';
    return 'default';
};

export interface DesignSystemControlProps {
    tone?: ComponentTone;
    state?: ComponentState;
    density?: ComponentDensity;
}

// Density is applied via data-density attribute on :root - no per-component class needed.
export const DENSITY_CLASS: Record<ComponentDensity, string> = {
    compact: '',
    comfortable: '',
    spacious: '',
};

export const TONE_CLASS: Record<ComponentTone, string> = {
    default: '',
    neutral: '',
    success:
        'data-[tone=success]:border-success/55 data-[tone=success]:text-success data-[ui-tone=success]:border-success/55 data-[ui-tone=success]:text-success',
    warning:
        'data-[tone=warning]:border-warning/55 data-[tone=warning]:text-warning data-[ui-tone=warning]:border-warning/55 data-[ui-tone=warning]:text-warning',
    destructive:
        'data-[tone=destructive]:border-destructive/55 data-[tone=destructive]:text-destructive data-[ui-tone=destructive]:border-destructive/55 data-[ui-tone=destructive]:text-destructive',
    info: 'data-[tone=info]:border-info/55 data-[tone=info]:text-info data-[ui-tone=info]:border-info/55 data-[ui-tone=info]:text-info',
};

export const BUTTON_TONE_CLASS: Record<ButtonVariant, Partial<Record<ButtonTone, string>>> = {
    default: {
        default: controlEmphasis,
        neutral: controlSurface,
        success: controlSuccess,
        warning: controlWarning,
        destructive: controlDestructive,
        info: controlInfo,
    },
    secondary: {
        success: cn(controlSurface, interactiveSuccess),
        warning: cn(controlSurface, 'ui-interactive-warning'),
        destructive: cn(controlSurface, interactiveDestructive),
        info: cn(controlSurface, interactiveInfo),
    },
    outline: {
        success: cn(controlOutline, interactiveSuccess),
        warning: cn(controlOutline, 'ui-interactive-warning'),
        destructive: cn(controlOutline, interactiveDestructive),
        info: cn(controlOutline, interactiveInfo),
    },
    ghost: {
        success: cn(controlGhost, interactiveGhostSuccess),
        warning: cn(controlGhost, interactiveGhostWarning),
        destructive: cn(controlGhost, interactiveGhostDestructive),
        info: cn(controlGhost, interactiveGhostInfo),
    },
    link: {
        success: cn(controlLink, interactiveSuccess),
        warning: cn(controlLink, 'ui-interactive-warning'),
        destructive: cn(controlLink, interactiveDestructive),
        info: cn(controlLink, interactiveInfo),
    },
};

export const STATE_CLASS: Record<ComponentState, string> = {
    default: '',
    loading:
        'data-[state=loading]:pointer-events-none data-[state=loading]:opacity-80 data-[ui-state=loading]:pointer-events-none data-[ui-state=loading]:opacity-80',
    error: 'data-[state=error]:border-destructive data-[state=error]:ring-2 data-[state=error]:ring-destructive/30 data-[ui-state=error]:border-destructive data-[ui-state=error]:ring-2 data-[ui-state=error]:ring-destructive/30',
    disabled:
        'data-[state=disabled]:pointer-events-none data-[state=disabled]:opacity-50 data-[ui-state=disabled]:pointer-events-none data-[ui-state=disabled]:opacity-50',
};
