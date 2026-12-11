// SPDX-License-Identifier: GPL-3.0-only

import * as React from 'react';
import { ArrowDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from './button';

// How close to the bottom still counts as following the conversation. It is
// small, so a short scroll up stops the follow at once instead of being pulled
// back down while a reply streams.
const PINNED_DISTANCE = 24;

interface MessageScrollerContextValue {
    atBottom: boolean;
    viewportRef: React.RefObject<HTMLDivElement>;
    onScroll: () => void;
    onContentResize: () => void;
    scrollToEnd: (options?: { behavior?: ScrollBehavior }) => void;
}

const MessageScrollerContext = React.createContext<MessageScrollerContextValue | null>(null);

function useScrollerContext(): MessageScrollerContextValue {
    const context = React.useContext(MessageScrollerContext);
    if (!context) {
        throw new Error('MessageScroller parts must be used within MessageScrollerProvider.');
    }
    return context;
}

/** Imperative handle for a conversation: jump to its newest message. */
function useMessageScroller() {
    const { scrollToEnd } = useScrollerContext();
    return React.useMemo(() => ({ scrollToEnd }), [scrollToEnd]);
}

// shortcut: follows the bottom only; no per-message anchoring or prepend
// restore. Upgrade when a chat needs to load older messages above the view.
function MessageScrollerProvider({
    autoScroll = false,
    children,
}: {
    /** Keep the newest message in view while content grows, until the person scrolls up. */
    autoScroll?: boolean;
    children: React.ReactNode;
}) {
    const viewportRef = React.useRef<HTMLDivElement>(null);
    const pinnedRef = React.useRef(true);
    const [atBottom, setAtBottom] = React.useState(true);

    const scrollToEnd = React.useCallback((options?: { behavior?: ScrollBehavior }) => {
        const el = viewportRef.current;
        if (!el) return;
        pinnedRef.current = true;
        if (options?.behavior === 'smooth' && typeof el.scrollTo === 'function') {
            el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
            return;
        }
        el.scrollTop = el.scrollHeight;
    }, []);

    const onScroll = React.useCallback(() => {
        const el = viewportRef.current;
        if (!el) return;
        const pinned = el.scrollHeight - el.scrollTop - el.clientHeight < PINNED_DISTANCE;
        pinnedRef.current = pinned;
        setAtBottom(pinned);
    }, []);

    const onContentResize = React.useCallback(() => {
        if (autoScroll && pinnedRef.current) scrollToEnd();
        else onScroll();
    }, [autoScroll, onScroll, scrollToEnd]);

    const value = React.useMemo(
        () => ({ atBottom, viewportRef, onScroll, onContentResize, scrollToEnd }),
        [atBottom, onScroll, onContentResize, scrollToEnd],
    );
    return (
        <MessageScrollerContext.Provider value={value}>{children}</MessageScrollerContext.Provider>
    );
}

function MessageScroller({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            data-slot='message-scroller'
            className={cn('relative flex size-full min-h-0 flex-col overflow-hidden', className)}
            {...props}
        />
    );
}

function MessageScrollerViewport({ className, ...props }: React.ComponentProps<'div'>) {
    const { viewportRef, onScroll } = useScrollerContext();
    return (
        <div
            ref={viewportRef}
            data-slot='message-scroller-viewport'
            data-message-scroller-viewport=''
            onScroll={onScroll}
            className={cn(
                'size-full min-h-0 min-w-0 overflow-y-auto overscroll-contain',
                className,
            )}
            {...props}
        />
    );
}

function MessageScrollerContent({ className, ...props }: React.ComponentProps<'div'>) {
    const { onContentResize } = useScrollerContext();
    const ref = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        const el = ref.current;
        if (!el || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(onContentResize);
        observer.observe(el);
        return () => observer.disconnect();
    }, [onContentResize]);

    return (
        <div
            ref={ref}
            data-slot='message-scroller-content'
            className={cn('flex min-h-full w-full min-w-0 max-w-full flex-col', className)}
            {...props}
        />
    );
}

function MessageScrollerItem({
    messageId,
    scrollAnchor = false,
    className,
    ...props
}: React.ComponentProps<'div'> & { messageId: string; scrollAnchor?: boolean }) {
    return (
        <div
            data-slot='message-scroller-item'
            data-message-id={messageId}
            data-scroll-anchor={scrollAnchor ? 'true' : 'false'}
            className={cn('min-w-0 shrink-0', className)}
            {...props}
        />
    );
}

/** Appears while the conversation is scrolled away from its end. */
function MessageScrollerButton({
    className,
    onClick,
    ...props
}: Omit<React.ComponentProps<typeof Button>, 'variant' | 'size' | 'children'>) {
    const { atBottom, scrollToEnd } = useScrollerContext();
    if (atBottom) return null;
    return (
        <Button
            type='button'
            variant='secondary'
            size='icon'
            aria-label='Scroll to latest message'
            data-slot='message-scroller-button'
            className={cn(
                'absolute bottom-3 left-1/2 -translate-x-1/2 shadow-elevation-md',
                className,
            )}
            onClick={event => {
                onClick?.(event);
                if (!event.defaultPrevented) scrollToEnd({ behavior: 'smooth' });
            }}
            {...props}
        >
            <ArrowDown className='size-3.5' aria-hidden />
        </Button>
    );
}

export {
    MessageScrollerProvider,
    MessageScroller,
    MessageScrollerViewport,
    MessageScrollerContent,
    MessageScrollerItem,
    MessageScrollerButton,
    useMessageScroller,
};
