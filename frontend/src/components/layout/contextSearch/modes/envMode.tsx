// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { Server } from 'lucide-react';

import { useEnvironmentSwitch } from '../../../../hooks/useEnvironmentSwitch';
import { useConnectionStore } from '../../../../stores/connectionStore';
import { buildSchemaDiffEnvironmentChoices } from '../../../../lib/schemaDiffSourceOptions';
import { CommandEmpty, CommandGroup, PaletteItem, PaletteItemBadge } from '../../../ui';
import type { EnvironmentKey } from '../../../../types/project';
import type { SearchModeDescriptor, SearchModeResultsProps } from './types';

const EnvironmentResults: React.FC<SearchModeResultsProps> = ({ query, onClose }) => {
    const { switchEnvironment, activeEnvironmentKey, activeProject } = useEnvironmentSwitch();
    const loadedConnections = useConnectionStore(state => state.connections);

    const choices = React.useMemo(
        () => buildSchemaDiffEnvironmentChoices(activeProject, loadedConnections),
        [activeProject, loadedConnections],
    );

    const normalizedQuery = query.trim().toLowerCase();
    const filtered = React.useMemo(
        () =>
            normalizedQuery
                ? choices.filter(option =>
                      `${option.environmentLabel} ${option.profileName} ${option.databaseName}`
                          .toLowerCase()
                          .includes(normalizedQuery),
                  )
                : choices,
        [choices, normalizedQuery],
    );

    const activeKey = activeEnvironmentKey || activeProject?.default_environment_key;

    if (!activeProject) {
        return <CommandEmpty>No active project.</CommandEmpty>;
    }

    return (
        <>
            <CommandEmpty>No environment matches your search.</CommandEmpty>
            {filtered.length > 0 ? (
                <CommandGroup heading='Environments'>
                    {filtered.map(option => (
                        <PaletteItem
                            key={option.environmentKey}
                            value={`env:${option.environmentKey}`}
                            onSelect={() => {
                                void switchEnvironment(
                                    option.environmentKey as EnvironmentKey,
                                ).then(() => onClose());
                            }}
                            icon={<Server size={12} />}
                            label={option.environmentLabel}
                            description={`${option.profileName || 'No connection'} · ${option.databaseName || 'No DB'}`}
                            meta={
                                option.environmentKey === activeKey ? (
                                    <PaletteItemBadge>active</PaletteItemBadge>
                                ) : undefined
                            }
                        />
                    ))}
                </CommandGroup>
            ) : null}
        </>
    );
};

export const envMode: SearchModeDescriptor = {
    id: 'env',
    prefix: '@env',
    description: 'Switch the active project environment',
    placeholder: 'Switch environment...',
    dialogTitle: 'Environments',
    Results: EnvironmentResults,
};
