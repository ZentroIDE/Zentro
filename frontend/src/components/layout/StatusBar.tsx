// SPDX-License-Identifier: GPL-3.0-only

import React, { useEffect, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { onConnectionChanged, onConnectionHandshake } from '../../lib/events';
import { cn } from '../../lib/cn';
import { CONNECTION_STATUS, TRANSACTION_STATUS } from '../../lib/constants';
import { useConnectionStore } from '../../stores/connectionStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useStatusStore } from '../../stores/statusStore';
import { APP_ZOOM_ENABLED, toZoomPercent, useZoomStore } from '../../stores/zoomStore';
import { useShortcutHint } from '../../lib/shortcutDisplay';
import { useZoneFocused } from '../../features/shortcuts/useZoneFocused';
import { useVimModeStore } from '../../stores/vimModeStore';
import {
    Button,
    HoverCard,
    HoverCardContent,
    HoverCardTrigger,
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '../ui';
import { interactiveIconAction, interactiveTransparentHover } from '../ui/contract';
import { StatusBarNotifications } from './StatusBarNotifications';
import { StatusBarActivity } from './StatusBarActivity';
import { StatusBarStats } from './StatusBarStats';

// Plain words for the failure categories shown in the bar; the raw code stays in the tooltip.
const FAILURE_LABEL: Record<string, string> = {
    syntax: 'SQL syntax',
    network: 'network',
    permission: 'permission denied',
    timeout: 'timed out',
    cancelled: 'cancelled',
    unknown: 'unknown',
};

export const StatusBar: React.FC = () => {
    const {
        status,
        message,
        transactionStatus,
        queryExecutionState,
        queryFailureCode,
        firstRowLatencyMs,
        setStatus,
        setConnectionLabel,
        setMessage,
    } = useStatusStore();
    const { activeProfile, connectionStatus } = useConnectionStore();
    const viewMode = useSettingsStore(state => state.viewMode);
    const zoomLevel = useZoomStore(state => state.zoomLevel);
    const zoomInHint = useShortcutHint('view.zoomIn');
    const zoomOutHint = useShortcutHint('view.zoomOut');
    const zoomResetHint = useShortcutHint('view.zoomReset');
    const zoomIn = useZoomStore(state => state.zoomIn);
    const zoomOut = useZoomStore(state => state.zoomOut);
    const resetZoom = useZoomStore(state => state.resetZoom);
    const zoomPct = toZoomPercent(zoomLevel);
    const vimMode = useVimModeStore(state => state.enabled);
    const tabStripFocused = useZoneFocused('tabStrip') && vimMode;
    // Connections opening a server session right now (e.g. the first query after
    // an idle disconnect): shown as connecting so a wait is never labelled connected.
    const [handshakes, setHandshakes] = useState<string[]>([]);

    useEffect(() => {
        if (connectionStatus === CONNECTION_STATUS.CONNECTED && activeProfile) {
            setStatus(CONNECTION_STATUS.CONNECTED);
            setConnectionLabel(`${activeProfile.name} (${activeProfile.driver})`);
        } else if (connectionStatus === CONNECTION_STATUS.CONNECTING && activeProfile) {
            setStatus(CONNECTION_STATUS.CONNECTING);
            setConnectionLabel(`Connecting to ${activeProfile.name}...`);
        } else if (connectionStatus === CONNECTION_STATUS.ERROR) {
            setStatus(CONNECTION_STATUS.ERROR);
            const name = activeProfile?.name || 'database';
            setConnectionLabel(`Failed to connect: ${name}`);
        } else {
            setStatus(CONNECTION_STATUS.DISCONNECTED);
            setConnectionLabel('No Connection');
        }
    }, [activeProfile, connectionStatus, setStatus, setConnectionLabel]);

    useEffect(() => {
        const unsub = onConnectionChanged(data => {
            if (data.status === CONNECTION_STATUS.CONNECTED && data.profile) {
                setStatus(CONNECTION_STATUS.CONNECTED);
                setConnectionLabel(`${data.profile.name} (${data.profile.driver})`);
            } else if (data.status === CONNECTION_STATUS.CONNECTING && data.profile) {
                setStatus(CONNECTION_STATUS.CONNECTING);
                setConnectionLabel(`Connecting to ${data.profile.name}...`);
            } else if (data.status === CONNECTION_STATUS.ERROR) {
                setStatus(CONNECTION_STATUS.ERROR);
                const name = data.profile?.name || 'database';
                setConnectionLabel(`Failed to connect: ${name}`);
            } else {
                setStatus(CONNECTION_STATUS.DISCONNECTED);
                setConnectionLabel('No Connection');
            }
        });
        return () => unsub();
    }, [setStatus, setConnectionLabel]);

    useEffect(
        () =>
            onConnectionHandshake(e => {
                const label = e.dbName ? `${e.profileName}/${e.dbName}` : e.profileName;
                setHandshakes(prev => {
                    if (!e.active) return prev.filter(l => l !== label);
                    return prev.includes(label) ? prev : [...prev, label];
                });
            }),
        [],
    );

    useEffect(() => {
        if (!message) return;
        const timer = setTimeout(() => setMessage(null), 4000);
        return () => clearTimeout(timer);
    }, [message, setMessage]);

    // The initial connect already reads "Connecting"; a handshake on an open
    // connection switches the bar to the same state while it runs.
    const handshaking = handshakes.length > 0 && status !== CONNECTION_STATUS.CONNECTING;
    const shownStatus = handshaking ? CONNECTION_STATUS.CONNECTING : status;

    // Connection state is the bar's fill. Each fill carries the text colour that is
    // readable on it (the solid-text token), in both themes.
    const barColor =
        {
            [CONNECTION_STATUS.CONNECTED]: 'bg-success text-(--state-success-solid-text)',
            [CONNECTION_STATUS.CONNECTING]: 'bg-accent text-(--state-info-solid-text)',
            [CONNECTION_STATUS.ERROR]: 'bg-destructive text-(--state-destructive-solid-text)',
            [CONNECTION_STATUS.FAILED]: 'bg-destructive text-(--state-destructive-solid-text)',
            [CONNECTION_STATUS.DISCONNECTED]: 'bg-warning text-(--state-warning-solid-text)',
        }[shownStatus as string] ?? 'bg-muted text-foreground';

    const txLabel = {
        [TRANSACTION_STATUS.NONE]: 'No transaction',
        [TRANSACTION_STATUS.ACTIVE]: 'Transaction open',
        [TRANSACTION_STATUS.ERROR]: 'Transaction failed',
    }[transactionStatus];

    return (
        <div
            className={cn(
                'relative z-panel-overlay overflow-visible flex items-center justify-between px-4 h6 shrink-0 transition-colors duration-500 ease-out',
                viewMode
                    ? 'bg-linear-to-r from-warning/70 to-destructive/70 text-background'
                    : barColor,
            )}
        >
            {!viewMode && (
                <span
                    aria-hidden
                    className={cn(
                        'pointer-events-none absolute inset-0 transition-opacity duration-500 ease-out',
                        shownStatus === CONNECTION_STATUS.CONNECTING
                            ? 'opacity-100 statusbar-connecting-overlay'
                            : 'opacity-0',
                    )}
                />
            )}
            <div className='flex min-w-0 items-center gap-3 text-label! font-normal'>
                {tabStripFocused && (
                    <span
                        className='shrink-0 font-mono text-label! font-semibold'
                        title='Tab strip navigation mode — h/l focus, Shift+h/l reorder, 0/$ ends, g0/g$ move to ends, </> switch group, 1-9 jump, x close, r rename, i/Enter/Esc back to editor'
                    >
                        -- TABS --
                    </span>
                )}
                {handshaking && (
                    <span
                        className='shrink-0 cursor-help text-label! font-normal'
                        title='Opening a new session to the server (TCP, TLS and login). Queries on it wait until this finishes.'
                        aria-live='polite'
                    >
                        {`Connecting to ${handshakes.join(', ')}…`}
                    </span>
                )}
                <span
                    className='shrink-0 cursor-help text-label! font-normal'
                    title='Transaction status (none/active/error)'
                >
                    {txLabel}
                </span>
                <span
                    className='shrink-0 cursor-help text-label! font-normal'
                    title='Query execution state (queued/running/streaming/done/cancelled/failed)'
                >
                    Query: {queryExecutionState}
                </span>
                {firstRowLatencyMs !== null && (
                    <span
                        className='shrink-0 cursor-help text-label! font-normal'
                        title='First row latency: time from query start to first row received'
                    >
                        First row: {firstRowLatencyMs} ms
                    </span>
                )}
                {queryFailureCode !== 'none' && (
                    <span
                        className='shrink-0 cursor-help text-label! font-normal'
                        title='Latest query failure category'
                    >
                        Error: {FAILURE_LABEL[queryFailureCode] ?? queryFailureCode}
                    </span>
                )}
                {message && (
                    <span
                        className='shrink-0 cursor-help rounded-md border border-current/20 bg-current/10 px-2 py-0.5 text-label! font-normal'
                        title={message}
                    >
                        {message}
                    </span>
                )}
            </div>
            <div className='flex items-center gap-2'>
                {APP_ZOOM_ENABLED && zoomPct !== 100 && (
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button
                                variant='ghost'
                                size='micro'
                                className={cn('text-inherit!', interactiveTransparentHover)}
                                aria-label={`Zoom ${zoomPct}%`}
                                title={`Zoom ${zoomPct}%`}
                            >
                                {zoomPct > 100 ? <ZoomIn /> : <ZoomOut />}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent
                            side='top'
                            align='end'
                            sideOffset={6}
                            className='w-auto p-2'
                            onOpenAutoFocus={e => e.preventDefault()}
                        >
                            <div className='flex items-center gap-1'>
                                <Button
                                    variant='ghost'
                                    size='icon'
                                    className={interactiveIconAction}
                                    title={`Zoom out (${zoomOutHint})`}
                                    onClick={zoomOut}
                                    aria-label='Zoom out'
                                >
                                    -
                                </Button>
                                <span className='min-w-12 text-center text-small font-medium tabular-nums text-foreground select-none'>
                                    {zoomPct}%
                                </span>
                                <Button
                                    variant='ghost'
                                    size='icon'
                                    className={interactiveIconAction}
                                    title={`Zoom in (${zoomInHint})`}
                                    onClick={zoomIn}
                                    aria-label='Zoom in'
                                >
                                    +
                                </Button>
                                <div className='w-px h-4 bg-border mx-0.5' />
                                <Button
                                    variant='ghost'
                                    size='default'
                                    className={interactiveIconAction}
                                    title={`Reset zoom (${zoomResetHint})`}
                                    onClick={resetZoom}
                                >
                                    Reset
                                </Button>
                            </div>
                        </PopoverContent>
                    </Popover>
                )}
                <StatusBarStats />
                <StatusBarActivity />
                <StatusBarNotifications />
            </div>
        </div>
    );
};
