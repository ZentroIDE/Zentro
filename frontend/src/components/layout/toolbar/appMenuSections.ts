// SPDX-License-Identifier: GPL-3.0-only

import {
    WindowMinimise,
    WindowToggleMaximise,
    Quit,
    WindowReload,
    WindowReloadApp,
    BrowserOpenURL,
} from '../../../../wailsjs/runtime/runtime';
import { getCommandById, type CommandId } from '../../../lib/shortcutRegistry';
import { listByCapability } from '../../../lib/plugin/registry';
import { APP_ZOOM_ENABLED } from '../../../stores/zoomStore';

import { APP_URL as WEBSITE_URL } from '../../../lib/appUrls';
import { startOnboardingTour } from '../../../features/onboarding/useOnboardingTour';
import { DISCORD_FEEDBACK_URL } from '../../../lib/feedback/discordChannels';
const ISSUE_TRACKER_URL = 'https://github.com/ZentroIDE/Zentro/issues';

export interface AppMenuItem {
    id: string;
    label: string;
    shortcut?: string;
    disabled?: boolean;
    danger?: boolean;
    hasBadge?: boolean;
    action: () => void | Promise<void>;
}

export interface AppMenuSection {
    id: string;
    title: string;
    items: AppMenuItem[];
}

export interface MenuContribution {
    sectionId: string;
    sectionTitle?: string;
    item: AppMenuItem;
}

interface BuildAppMenuSectionsParams {
    getShortcut: (commandId: CommandId) => string;
    isChecking: boolean;
    hasUpdate: boolean;
    onCheckForUpdates: () => void | Promise<void>;
    onOpenAbout: () => void;
    onOpenLicense: () => void;
    onOpenTipOfTheDay: () => void;
}

function getCommand(commandId: CommandId) {
    return getCommandById(commandId);
}

const menuContributions = new Map<string, MenuContribution>();

export function registerMenuContribution(contribution: MenuContribution): () => void {
    menuContributions.set(contribution.item.id, contribution);
    return () => {
        menuContributions.delete(contribution.item.id);
    };
}

function applyMenuContributions(baseSections: AppMenuSection[]): AppMenuSection[] {
    if (menuContributions.size === 0) return baseSections;

    const sections = baseSections.map(section => ({
        ...section,
        items: [...section.items],
    }));

    for (const contribution of menuContributions.values()) {
        const section = sections.find(s => s.id === contribution.sectionId);
        if (section) {
            const existingIndex = section.items.findIndex(item => item.id === contribution.item.id);
            if (existingIndex >= 0) {
                section.items[existingIndex] = contribution.item;
            } else {
                section.items.push(contribution.item);
            }
            continue;
        }

        sections.push({
            id: contribution.sectionId,
            title: contribution.sectionTitle || contribution.sectionId,
            items: [contribution.item],
        });
    }

    return sections;
}

function applyPluginMenuContributions(baseSections: AppMenuSection[]): AppMenuSection[] {
    const pluginContributions = listByCapability('ui.menu');
    if (pluginContributions.length === 0) return baseSections;

    const sections = baseSections.map(section => ({
        ...section,
        items: [...section.items],
    }));

    for (const contribution of pluginContributions) {
        for (const menuItem of contribution.menus ?? []) {
            const section = sections.find(s => s.id === menuItem.sectionId);
            if (section) {
                const existingIndex = section.items.findIndex(item => item.id === menuItem.item.id);
                if (existingIndex >= 0) {
                    section.items[existingIndex] = menuItem.item;
                } else {
                    section.items.push(menuItem.item);
                }
                continue;
            }

            sections.push({
                id: menuItem.sectionId,
                title: menuItem.sectionTitle || menuItem.sectionId,
                items: [menuItem.item],
            });
        }
    }

    return sections;
}

export function buildAppMenuSections({
    getShortcut,
    isChecking,
    hasUpdate,
    onCheckForUpdates,
    onOpenAbout,
    onOpenLicense,
    onOpenTipOfTheDay,
}: BuildAppMenuSectionsParams): AppMenuSection[] {
    const reloadCommand = getCommand('app.reload');
    const newTabCommand = getCommand('editor.newTab');
    const closeTabCommand = getCommand('editor.closeTab');
    const formatQueryCommand = getCommand('editor.formatQuery');
    const openSettingsCommand = getCommand('view.openSettings');
    const openShortcutsCommand = getCommand('view.openShortcuts');
    const zoomInCommand = getCommand('view.zoomIn');
    const zoomOutCommand = getCommand('view.zoomOut');
    const zoomResetCommand = getCommand('view.zoomReset');
    const toggleSidebarCommand = getCommand('layout.toggleSidebar');
    const toggleResultPanelCommand = getCommand('layout.toggleResultPanel');
    const toggleRightSidebarCommand = getCommand('layout.toggleRightSidebar');

    const baseSections: AppMenuSection[] = [
        {
            id: 'file',
            title: 'File',
            items: [
                {
                    id: 'file.reload',
                    label: reloadCommand?.label || 'Reload Frontend',
                    shortcut: getShortcut('app.reload'),
                    action: () => reloadCommand?.action() || WindowReloadApp(),
                },
                {
                    id: 'file.quit',
                    label: 'Quit',
                    danger: true,
                    action: () => Quit(),
                },
            ],
        },
        {
            id: 'edit',
            title: 'Edit',
            items: [
                {
                    id: 'edit.newTab',
                    label: newTabCommand?.label || 'New Query Tab',
                    shortcut: getShortcut('editor.newTab'),
                    action: () => newTabCommand?.action(),
                },
                {
                    id: 'edit.closeTab',
                    label: closeTabCommand?.label || 'Close Current Tab',
                    shortcut: getShortcut('editor.closeTab'),
                    action: () => closeTabCommand?.action(),
                },
                {
                    id: 'edit.formatQuery',
                    label: formatQueryCommand?.label || 'Format Query',
                    shortcut: getShortcut('editor.formatQuery'),
                    action: () => formatQueryCommand?.action(),
                },
            ],
        },
        {
            id: 'view',
            title: 'View',
            items: [
                {
                    id: 'view.settings',
                    label: openSettingsCommand?.label || 'Settings',
                    shortcut: getShortcut('view.openSettings'),
                    action: () => openSettingsCommand?.action(),
                },
                {
                    id: 'view.shortcuts',
                    label: openShortcutsCommand?.label || 'Keyboard Shortcuts',
                    shortcut: getShortcut('view.openShortcuts'),
                    action: () => openShortcutsCommand?.action(),
                },
                ...(APP_ZOOM_ENABLED
                    ? [
                          {
                              id: 'view.zoomIn',
                              label: zoomInCommand?.label || 'Zoom In',
                              shortcut: getShortcut('view.zoomIn'),
                              action: () => zoomInCommand?.action(),
                          },
                          {
                              id: 'view.zoomOut',
                              label: zoomOutCommand?.label || 'Zoom Out',
                              shortcut: getShortcut('view.zoomOut'),
                              action: () => zoomOutCommand?.action(),
                          },
                          {
                              id: 'view.zoomReset',
                              label: zoomResetCommand?.label || 'Reset Zoom',
                              shortcut: getShortcut('view.zoomReset'),
                              action: () => zoomResetCommand?.action(),
                          },
                      ]
                    : []),
                {
                    id: 'view.sidebar',
                    label: toggleSidebarCommand?.label || 'Toggle Sidebar',
                    shortcut: getShortcut('layout.toggleSidebar'),
                    action: () => toggleSidebarCommand?.action(),
                },
                {
                    id: 'view.resultPanel',
                    label: toggleResultPanelCommand?.label || 'Toggle Result Panel',
                    shortcut: getShortcut('layout.toggleResultPanel'),
                    action: () => toggleResultPanelCommand?.action(),
                },
                {
                    id: 'view.rightSidebar',
                    label: toggleRightSidebarCommand?.label || 'Toggle Right Sidebar',
                    shortcut: getShortcut('layout.toggleRightSidebar'),
                    action: () => toggleRightSidebarCommand?.action(),
                },
            ],
        },
        {
            id: 'window',
            title: 'Window',
            items: [
                {
                    id: 'window.minimize',
                    label: 'Minimize',
                    action: () => WindowMinimise(),
                },
                {
                    id: 'window.maximize',
                    label: 'Maximize / Restore',
                    action: () => WindowToggleMaximise(),
                },
            ],
        },
        {
            id: 'help',
            title: 'Help',
            items: [
                {
                    id: 'help.about',
                    label: 'About Zentro',
                    action: () => onOpenAbout(),
                },
                {
                    id: 'help.checkUpdates',
                    label: isChecking ? 'Checking for updates...' : 'Check for Updates',
                    disabled: isChecking,
                    hasBadge: hasUpdate,
                    action: () => onCheckForUpdates(),
                },
                {
                    id: 'help.license',
                    label: 'License',
                    action: () => onOpenLicense(),
                },
                {
                    id: 'help.releaseNotes',
                    label: 'Release Notes',
                    action: () => BrowserOpenURL(`${WEBSITE_URL}/changelog`),
                },
                {
                    id: 'help.tipOfTheDay',
                    label: 'Show "Tip of the Day"',
                    action: () => onOpenTipOfTheDay(),
                },
                {
                    id: 'help.restartOnboardingTour',
                    label: 'Restart Onboarding Tour',
                    action: () => startOnboardingTour(),
                },
                {
                    id: 'help.reportIssue',
                    label: 'Report Issue',
                    action: () => BrowserOpenURL(ISSUE_TRACKER_URL),
                },
                ...(DISCORD_FEEDBACK_URL
                    ? [
                          {
                              id: 'help.discordFeedback',
                              label: 'Discord Feedback',
                              action: () => BrowserOpenURL(DISCORD_FEEDBACK_URL),
                          },
                      ]
                    : []),
            ],
        },
    ];

    return applyPluginMenuContributions(applyMenuContributions(baseSections));
}
