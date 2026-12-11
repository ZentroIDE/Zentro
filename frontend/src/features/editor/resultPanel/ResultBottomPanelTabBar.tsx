// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { type LucideIcon } from 'lucide-react';

import { useSmoothWheelScroll } from '../../../hooks/useSmoothWheelScroll';
import { TabStrip, TabStripItem, TabStripItems } from '../../../components/ui';

interface ResultTabItem {
    id: string;
    label: string;
    title?: string;
    running?: boolean;
    /** The result holds edits that were never saved. */
    unsaved?: boolean;
}

interface ExplainTabItem {
    id: string;
    label: string;
    running?: boolean;
}

interface BottomPanelTabItem {
    id: string;
    icon: LucideIcon;
    title: string;
    getBadge?: () => string | number | null | undefined;
}

interface ResultBottomPanelTabBarProps {
    resultTabs: ResultTabItem[];
    activeResultTabId?: string | null;
    explainTabs: ExplainTabItem[];
    activeExplainTabId?: string | null;
    bottomPanels: BottomPanelTabItem[];
    activeBottomPanelId?: string | null;
    bottomPanelView: 'result' | 'panel';
    onSelectResultTab: (id: string) => void;
    onCloseResultTab: (id: string) => void;
    onToggleBottomPanel: (id: string) => void;
    onCloseExplainTab: (id: string) => void;
}

export const ResultBottomPanelTabBar: React.FC<ResultBottomPanelTabBarProps> = ({
    resultTabs,
    activeResultTabId,
    explainTabs,
    activeExplainTabId,
    bottomPanels,
    activeBottomPanelId,
    bottomPanelView,
    onSelectResultTab,
    onCloseResultTab,
    onToggleBottomPanel,
    onCloseExplainTab,
}) => {
    const resultTabsScrollRef = React.useRef<HTMLDivElement>(null);
    useSmoothWheelScroll(resultTabsScrollRef, { axis: 'x' });

    return (
        <TabStrip>
            <TabStripItems ref={resultTabsScrollRef} className='transition-opacity'>
                {resultTabs.map(item => {
                    const isActive = bottomPanelView === 'result' && item.id === activeResultTabId;
                    return (
                        <TabStripItem
                            key={item.id}
                            tabId={item.id}
                            active={isActive}
                            onActivate={() => onSelectResultTab(item.id)}
                            onClose={() => onCloseResultTab(item.id)}
                            closeLabel={`Close ${item.label}`}
                            title={item.title || item.label}
                        >
                            <span>{item.label}</span>
                            {item.unsaved && (
                                <span
                                    className='h-1.5 w-1.5 shrink-0 rounded-full bg-warning'
                                    aria-label='Unsaved changes'
                                    title='Unsaved changes'
                                />
                            )}
                            {item.running && (
                                <span
                                    className='w-1.5 h-1.5 rounded-full bg-success shrink-0 animate-pulse'
                                    role='status'
                                    aria-label='Running'
                                    title='Running'
                                />
                            )}
                        </TabStripItem>
                    );
                })}
            </TabStripItems>

            <div className='flex h-full gap-1 shrink-0 mt-0.5'>
                {explainTabs.map(item => {
                    const isActive = bottomPanelView === 'panel' && activeExplainTabId === item.id;
                    return (
                        <TabStripItem
                            key={item.id}
                            tabId={item.id}
                            active={isActive}
                            onActivate={() => onToggleBottomPanel(item.id)}
                            onClose={() => onCloseExplainTab(item.id)}
                            closeLabel={`Close ${item.label}`}
                        >
                            <span>{item.label}</span>
                            {item.running && (
                                <span
                                    className='w-1.5 h-1.5 rounded-full bg-success shrink-0 animate-pulse'
                                    role='status'
                                    aria-label='Running'
                                    title='Running'
                                />
                            )}
                        </TabStripItem>
                    );
                })}

                {bottomPanels.map(item => {
                    const isActive = bottomPanelView === 'panel' && activeBottomPanelId === item.id;
                    const badge = item.getBadge?.();
                    const Icon = item.icon;
                    return (
                        <TabStripItem
                            key={item.id}
                            tabId={item.id}
                            title={item.title}
                            active={isActive}
                            onActivate={() => onToggleBottomPanel(item.id)}
                            className='px-3'
                        >
                            <Icon size={13} />
                            {badge !== undefined && badge !== null && badge !== 0 && (
                                <span
                                    className='w-2 h-2 rounded-full bg-success shrink-0 animate-pulse'
                                    role='status'
                                    aria-label='Has activity'
                                />
                            )}
                        </TabStripItem>
                    );
                })}
            </div>
        </TabStrip>
    );
};
