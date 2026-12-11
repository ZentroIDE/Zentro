// SPDX-License-Identifier: GPL-3.0-only

import * as React from 'react';
import { type DialogProps } from '@radix-ui/react-dialog';
import { Command as CommandPrimitive } from 'cmdk';
import { Search } from 'lucide-react';
import { cn } from '@/lib/cn';
import { interactiveCommandItem } from './contract';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog';

const Command = React.forwardRef<
    React.ElementRef<typeof CommandPrimitive>,
    React.ComponentPropsWithoutRef<typeof CommandPrimitive>
>(({ className, ...props }, ref) => (
    <CommandPrimitive
        ref={ref}
        className={cn(
            'flex h-full w-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground',
            className,
        )}
        {...props}
    />
));
Command.displayName = CommandPrimitive.displayName;

interface SpotlightDialogProps extends DialogProps {
    children: React.ReactNode;
    title: string;
    description?: string;
}

/**
 * Shared shell for top-anchored "spotlight" style dialogs (context search, command
 * palette, ...): full-screen transparent overlay, panel slides in from the top.
 */
const SpotlightDialog = ({
    children,
    title,
    description,
    onOpenChange,
    ...props
}: SpotlightDialogProps) => (
    <Dialog onOpenChange={onOpenChange} {...props}>
        <DialogContent
            size='full'
            showCloseButton={false}
            className='flex items-start justify-center bg-transparent border-none shadow-none pt-[15vh]'
            // The content fills the whole screen, so a click beside the panel
            // lands on the content itself and Radix never treats it as
            // "outside" - close on a press on the bare backdrop ourselves.
            onPointerDown={event => {
                if (event.target === event.currentTarget) onOpenChange?.(false);
            }}
        >
            <DialogTitle className='sr-only'>{title}</DialogTitle>
            {description ? (
                <DialogDescription className='sr-only'>{description}</DialogDescription>
            ) : null}
            {children}
        </DialogContent>
    </Dialog>
);

const SpotlightPanel = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
    ({ className, ...props }, ref) => (
        <div
            ref={ref}
            className={cn(
                'w-180 max-h-140 flex flex-col bg-card border border-border rounded-md shadow-elevation-lg overflow-hidden duration-150',
                className,
            )}
            {...props}
        />
    ),
);
SpotlightPanel.displayName = 'SpotlightPanel';

interface CommandInputProps extends React.ComponentPropsWithoutRef<typeof CommandPrimitive.Input> {
    hideIcon?: boolean;
    /** Trailing content sharing the input's row (e.g. scriptMode's match-count
     *  summary) — laid out by flex, never absolutely positioned over the
     *  input's own text. */
    accessory?: React.ReactNode;
}

const CommandInput = React.forwardRef<
    React.ElementRef<typeof CommandPrimitive.Input>,
    CommandInputProps
>(({ className, hideIcon = false, accessory, ...props }, ref) => (
    <div className='flex items-center gap-2 px-3' cmdk-input-wrapper=''>
        {!hideIcon && <Search className='mr-2 h-4 w-4 shrink-0 opacity-50' />}
        <CommandPrimitive.Input
            ref={ref}
            className={cn(
                'flex h-10 w-full min-w-0 flex-1 rounded-md bg-transparent px-0 text-small outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50',
                className,
            )}
            {...props}
        />
        {accessory}
    </div>
));
CommandInput.displayName = CommandPrimitive.Input.displayName;

const CommandList = React.forwardRef<
    React.ElementRef<typeof CommandPrimitive.List>,
    React.ComponentPropsWithoutRef<typeof CommandPrimitive.List>
>(({ className, ...props }, ref) => (
    <CommandPrimitive.List
        ref={ref}
        className={cn('max-h-[300px] overflow-y-auto overflow-x-hidden', className)}
        {...props}
    />
));
CommandList.displayName = CommandPrimitive.List.displayName;

const CommandEmpty = React.forwardRef<
    React.ElementRef<typeof CommandPrimitive.Empty>,
    React.ComponentPropsWithoutRef<typeof CommandPrimitive.Empty>
>((props, ref) => (
    <CommandPrimitive.Empty
        ref={ref}
        className='py-6 text-center text-body text-muted-foreground'
        {...props}
    />
));
CommandEmpty.displayName = CommandPrimitive.Empty.displayName;

const CommandGroup = React.forwardRef<
    React.ElementRef<typeof CommandPrimitive.Group>,
    React.ComponentPropsWithoutRef<typeof CommandPrimitive.Group>
>(({ className, ...props }, ref) => (
    <CommandPrimitive.Group
        ref={ref}
        className={cn(
            'overflow-clip p-1 [&_[cmdk-group-heading]]:sticky [&_[cmdk-group-heading]]:top-0 [&_[cmdk-group-heading]]:z-10 [&_[cmdk-group-heading]]:bg-card text-foreground **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1 **:[[cmdk-group-heading]]:text-label **:[[cmdk-group-heading]]:font-normal **:[[cmdk-group-heading]]:tracking-wide **:[[cmdk-group-heading]]:text-muted-foreground',
            className,
        )}
        {...props}
    />
));
CommandGroup.displayName = CommandPrimitive.Group.displayName;

const CommandSeparator = React.forwardRef<
    React.ElementRef<typeof CommandPrimitive.Separator>,
    React.ComponentPropsWithoutRef<typeof CommandPrimitive.Separator>
>(({ className, ...props }, ref) => (
    <CommandPrimitive.Separator
        ref={ref}
        className={cn('-mx-1 h-px bg-border', className)}
        {...props}
    />
));
CommandSeparator.displayName = CommandPrimitive.Separator.displayName;

const CommandItem = React.forwardRef<
    React.ElementRef<typeof CommandPrimitive.Item>,
    React.ComponentPropsWithoutRef<typeof CommandPrimitive.Item>
>(({ className, ...props }, ref) => (
    <CommandPrimitive.Item
        ref={ref}
        className={cn(
            'relative flex cursor-default select-none items-center gap-2 rounded-md px-2 py-1.5 text-small outline-none',
            interactiveCommandItem,
            'data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50',
            className,
        )}
        {...props}
    />
));
CommandItem.displayName = CommandPrimitive.Item.displayName;

const CommandShortcut = ({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) => (
    <span
        className={cn('ml-auto text-label tracking-wide text-muted-foreground', className)}
        {...props}
    />
);
CommandShortcut.displayName = 'CommandShortcut';

interface PaletteItemProps extends React.ComponentPropsWithoutRef<typeof CommandPrimitive.Item> {
    /** Leading glyph (a lucide icon element, sized by the row itself). */
    icon?: React.ReactNode;
    /** Primary text — the thing being searched for or acted on. */
    label: React.ReactNode;
    /** Short muted text right after the label (same line, truncates with it) —
     *  e.g. a connection name, a "(from X)" qualifier. */
    description?: React.ReactNode;
    /** Right-aligned trailing content — a kind/schema pair, a PaletteItemBadge,
     *  a CommandShortcut, or any combination via a wrapping fragment. */
    meta?: React.ReactNode;
    /** The selected-row tint recipe: 'default' (neutral, every action-style
     *  mode — commands, branches, environments, scopes) or 'primary' (tinted,
     *  the schema/object search fallback mode, which is the row you land on
     *  most often and reads better with more visual weight). */
    tone?: 'default' | 'primary';
    /** Shown as the row's `title` while `disabled` — lets a palette surface a
     *  reason instead of simply hiding the row. */
    disabledReason?: string;
}

/**
 * The one row shape every Spotlight palette search mode renders with (see
 * contextSearch/modes/*) — commands, schema objects, git branches,
 * environments, scripts, the scope/help directories. Fixed height and
 * padding, one icon slot, one truncating label+description line, one
 * right-aligned meta slot. A mode that needs a materially different row
 * shape (the script-search summary accessory, say) still composes this, not
 * a one-off `CommandItem` + ad-hoc className.
 */
const PaletteItem = React.forwardRef<
    React.ElementRef<typeof CommandPrimitive.Item>,
    PaletteItemProps
>(
    (
        { icon, label, description, meta, tone = 'default', disabledReason, className, ...props },
        ref,
    ) => (
        <CommandItem
            ref={ref}
            title={props.disabled ? disabledReason : undefined}
            className={cn(
                // CommandItem's own base is cursor-default; every palette
                // row is clickable, so this recipe owns cursor-pointer
                // instead of leaving each mode to re-add it.
                'h-8 cursor-pointer gap-2 px-2',
                tone === 'primary' && 'ui-interactive-command-item-primary',
                className,
            )}
            {...props}
        >
            {icon && (
                <span className='flex shrink-0 items-center text-muted-foreground [&_svg]:size-3'>
                    {icon}
                </span>
            )}
            <span className='flex min-w-0 flex-1 items-center gap-2'>
                <span className='truncate'>{label}</span>
                {description && (
                    <span className='truncate text-label text-muted-foreground'>{description}</span>
                )}
            </span>
            {meta && <span className='ml-auto flex shrink-0 items-center gap-2'>{meta}</span>}
        </CommandItem>
    ),
);
PaletteItem.displayName = 'PaletteItem';

/** The small "active"/"current"/"default" trailing tag a palette row uses to
 *  mark the item that's already selected elsewhere in the app — the current
 *  git branch, the active environment, and so on. */
const PaletteItemBadge = ({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) => (
    <span
        className={cn('text-label font-semibold text-(--interactive-text)', className)}
        {...props}
    />
);
PaletteItemBadge.displayName = 'PaletteItemBadge';

export {
    Command,
    SpotlightDialog,
    SpotlightPanel,
    CommandInput,
    CommandList,
    CommandEmpty,
    CommandGroup,
    CommandItem,
    CommandShortcut,
    CommandSeparator,
    PaletteItem,
    PaletteItemBadge,
};
