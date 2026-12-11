// SPDX-License-Identifier: GPL-3.0-only

import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Bubble, BubbleContent } from './bubble';
import { Button } from './button';
import { Message, MessageContent } from './message';
import {
    MessageScroller,
    MessageScrollerButton,
    MessageScrollerContent,
    MessageScrollerItem,
    MessageScrollerProvider,
    MessageScrollerViewport,
    useMessageScroller,
} from './message-scroller';

function geometry(el: HTMLElement, { scrollHeight, clientHeight }: Record<string, number>) {
    Object.defineProperty(el, 'scrollHeight', { configurable: true, value: scrollHeight });
    Object.defineProperty(el, 'clientHeight', { configurable: true, value: clientHeight });
}

function Thread({ autoScroll }: { autoScroll?: boolean }) {
    return (
        <MessageScrollerProvider autoScroll={autoScroll}>
            <MessageScroller>
                <MessageScrollerViewport data-testid='viewport'>
                    <MessageScrollerContent>
                        <MessageScrollerItem messageId='m1' scrollAnchor>
                            hello
                        </MessageScrollerItem>
                    </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton />
            </MessageScroller>
        </MessageScrollerProvider>
    );
}

describe('Message and Bubble', () => {
    it('carry alignment and variant for styling', () => {
        render(
            <Message align='end' data-testid='message'>
                <MessageContent>
                    <Bubble align='end' variant='muted' data-testid='bubble'>
                        <BubbleContent>hi</BubbleContent>
                    </Bubble>
                </MessageContent>
            </Message>,
        );
        expect(screen.getByTestId('message')).toHaveAttribute('data-align', 'end');
        expect(screen.getByTestId('bubble')).toHaveAttribute('data-variant', 'muted');
        expect(screen.getByText('hi')).toHaveAttribute('data-slot', 'bubble-content');
    });
});

describe('MessageScroller', () => {
    it('marks the viewport and items for lookups', () => {
        render(<Thread />);
        expect(screen.getByTestId('viewport')).toHaveAttribute('data-message-scroller-viewport');
        const item = screen.getByText('hello');
        expect(item).toHaveAttribute('data-message-id', 'm1');
        expect(item).toHaveAttribute('data-scroll-anchor', 'true');
    });

    it('shows the scroll button only when scrolled away from the end, and jumps down on click', () => {
        render(<Thread />);
        const viewport = screen.getByTestId('viewport');
        geometry(viewport, { scrollHeight: 1000, clientHeight: 400 });

        expect(screen.queryByRole('button', { name: 'Scroll to latest message' })).toBeNull();

        viewport.scrollTop = 100;
        fireEvent.scroll(viewport);
        const button = screen.getByRole('button', { name: 'Scroll to latest message' });

        fireEvent.click(button);
        expect(viewport.scrollTop).toBe(1000);

        // The scroll event the jump causes puts it back at the end.
        fireEvent.scroll(viewport);
        expect(screen.queryByRole('button', { name: 'Scroll to latest message' })).toBeNull();
    });

    it('follows growth while at the end and stops once the person scrolls up', () => {
        let resize: () => void = () => {};
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(cb: () => void) {
                    resize = cb;
                }
                observe() {}
                disconnect() {}
            },
        );
        try {
            render(<Thread autoScroll />);
            const viewport = screen.getByTestId('viewport');
            geometry(viewport, { scrollHeight: 1000, clientHeight: 400 });

            act(() => resize());
            expect(viewport.scrollTop).toBe(1000);

            viewport.scrollTop = 100;
            fireEvent.scroll(viewport);
            geometry(viewport, { scrollHeight: 1400, clientHeight: 400 });
            act(() => resize());
            expect(viewport.scrollTop).toBe(100);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('lets a caller jump to the end through the hook', () => {
        function Jump() {
            const { scrollToEnd } = useMessageScroller();
            return (
                <Button variant='secondary' onClick={() => scrollToEnd()}>
                    jump
                </Button>
            );
        }
        render(
            <MessageScrollerProvider>
                <MessageScrollerViewport data-testid='viewport' />
                <Jump />
            </MessageScrollerProvider>,
        );
        const viewport = screen.getByTestId('viewport');
        geometry(viewport, { scrollHeight: 700, clientHeight: 300 });
        fireEvent.click(screen.getByText('jump'));
        expect(viewport.scrollTop).toBe(700);
    });
});
