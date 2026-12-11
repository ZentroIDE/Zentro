// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { create } from 'zustand';
import {
    Button,
    Label,
    Popover,
    PopoverAnchor,
    PopoverContent,
    RadioGroup,
    RadioGroupItem,
    Textarea,
} from '../../components/ui';
import { useToast } from '../../components/layout/Toast';
import { getApiGateway } from '../../platform/apiGatewayRuntime';

// shortcut: the feedback API only takes a 1-5 rating plus a comment, so each
// reason carries a rating and its label is prefixed to the comment; send the
// reason as its own field once the API has one.
const REASONS = [
    { id: 'daily', label: 'Nothing, it already is', rating: 5 },
    { id: 'feature', label: 'Missing a feature I need', rating: 2 },
    { id: 'connect', label: "Couldn't connect or set up my database", rating: 1 },
    { id: 'bugs', label: 'Too slow or buggy', rating: 1 },
    { id: 'habit', label: 'My current tool is good enough', rating: 3 },
    { id: 'trying', label: 'Still just trying it out', rating: 3 },
] as const;

function submitFeedback(rating: number, comment: string) {
    void getApiGateway()
        .settings.submitFeedback?.(rating, comment)
        ?.catch(() => {
            // Best-effort: never surface a failure for this low-friction ask.
        });
}

const usePromptStore = create(() => ({ open: false }));

/** Opens the feedback prompt. Caller is responsible for only invoking this once
 *  ShouldPromptForFeedback/MarkFeedbackPrompted have been checked (see
 *  useFeedbackPrompt). */
export function showFeedbackPrompt() {
    usePromptStore.setState({ open: true });
}

function FeedbackPromptBody() {
    const { toast } = useToast();
    const [reasonId, setReasonId] = React.useState('');
    const [comment, setComment] = React.useState('');
    const reason = REASONS.find(r => r.id === reasonId);

    const close = () => usePromptStore.setState({ open: false });

    const notNow = () => {
        void getApiGateway()
            .settings.snoozeFeedbackPrompt?.()
            ?.catch(() => {
                // Best-effort: worst case the prompt just does not come back.
            });
        close();
    };

    const send = () => {
        if (!reason) return;
        submitFeedback(reason.rating, `[${reason.label}] ${comment.trim()}`.trim());
        close();
        toast.success('Thanks for the feedback!');
    };

    return (
        <>
            <div className='flex flex-col gap-1'>
                <p
                    id='feedback-prompt-title'
                    className='text-section font-semibold text-foreground'
                >
                    What&apos;s keeping Zentro from being your daily SQL tool?
                </p>
                <p className='text-label text-muted-foreground'>
                    We read every response ourselves — it genuinely shapes what we build next.
                </p>
            </div>

            <RadioGroup
                value={reasonId}
                onValueChange={setReasonId}
                aria-labelledby='feedback-prompt-title'
                className='flex flex-col gap-2'
            >
                {REASONS.map(({ id, label }) => (
                    <div key={id} className='flex items-center gap-2'>
                        <RadioGroupItem value={id} id={`feedback-reason-${id}`} />
                        <Label htmlFor={`feedback-reason-${id}`} className='font-normal!'>
                            {label}
                        </Label>
                    </div>
                ))}
            </RadioGroup>

            <Textarea
                value={comment}
                onChange={e => setComment(e.target.value)}
                aria-label='Details'
                placeholder='Which feature, database or problem? (optional)'
                rows={3}
                className='resize-none bg-background text-label'
            />

            <div className='flex items-center justify-end gap-2'>
                <Button type='button' variant='ghost' size='default' onClick={notNow}>
                    Not now
                </Button>
                <Button
                    type='button'
                    variant='default'
                    size='default'
                    disabled={!reason}
                    onClick={send}
                >
                    Send
                </Button>
            </div>
        </>
    );
}

/** The one-time feedback prompt: one reason to pick plus an optional comment,
 *  in a popover pinned above the status bar. Mounted once in AppShell. */
export function FeedbackPrompt() {
    const open = usePromptStore(state => state.open);
    // No onOpenChange: only Send / Not now close it, so a click or Esc in the
    // editor cannot burn the one ask. Focus stays where the user was typing.
    return (
        <Popover open={open}>
            <PopoverAnchor className='fixed bottom-8 right-4' />
            <PopoverContent
                side='top'
                align='end'
                aria-labelledby='feedback-prompt-title'
                className='flex w-96 flex-col gap-2.5 px-5 py-4'
                onOpenAutoFocus={e => e.preventDefault()}
                onEscapeKeyDown={e => e.preventDefault()}
            >
                <FeedbackPromptBody />
            </PopoverContent>
        </Popover>
    );
}
