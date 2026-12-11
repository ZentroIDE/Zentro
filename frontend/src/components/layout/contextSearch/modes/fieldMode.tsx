// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';

import {
    KIND_LABEL,
    type ObjectKind,
    type SearchItem,
} from '../../../../lib/contextSearchTemplates';
import { getErrorMessage } from '../../../../lib/errors';
import { matchFields, type FieldMatchRow } from '../../../../lib/fieldSearch';
import { useConnectionStore } from '../../../../stores/connectionStore';
import { useEditorStore } from '../../../../stores/editorStore';
import { useEnvironmentStore } from '../../../../stores/environmentStore';
import { useFieldIndexStore } from '../../../../stores/fieldIndexStore';
import { useSchemaStore, type SchemaNode } from '../../../../stores/schemaStore';
import { CommandEmpty, PaletteItem } from '../../../ui';
import { highlightMatch } from '../../ScriptSearchResults';
import { useToast } from '../../Toast';
import { KIND_ICON } from '../kindIcons';
import { SearchResultContextMenu, type ContextSearchAction } from '../SearchResultContextMenu';
import { useContextSearchMenuActions } from '../useContextSearchMenuActions';
import type { SearchModeDescriptor, SearchModeResultsProps } from './types';

const MAX_COLUMNS_SHOWN = 3;

interface ItemContextMenu {
    x: number;
    y: number;
    item: SearchItem;
}

// ColumnRef carries no table kind, so recover it from the schema tree.
function buildKindLookup(tree: SchemaNode[] | undefined): Map<string, ObjectKind> {
    const kinds = new Map<string, ObjectKind>();
    for (const schema of tree ?? []) {
        const add = (kind: ObjectKind, names?: string[]) =>
            names?.forEach(name => kinds.set(`${schema.Name}.${name}`, kind));
        add('view', schema.Views);
        add('materialized_view', schema.MaterializedViews);
        add('foreign_table', schema.ForeignTables);
    }
    return kinds;
}

function toSearchItem(row: FieldMatchRow, kind: ObjectKind): SearchItem {
    const qualifiedName = `${row.schema}.${row.table}`;
    return {
        id: `${kind}:${qualifiedName}`,
        kind,
        schema: row.schema,
        name: row.table,
        qualifiedName,
        keywords: qualifiedName.toLowerCase(),
    };
}

const FieldResults: React.FC<SearchModeResultsProps> = ({ query, onClose }) => {
    const { toast } = useToast();
    const { activeProfile, isConnected } = useConnectionStore();
    const addTab = useEditorStore(state => state.addTab);
    const activeEnvironmentKey = useEnvironmentStore(state => state.activeEnvironmentKey);
    const loadIndex = useFieldIndexStore(state => state.load);

    const connectionID = activeProfile?.id || '';
    const dbName = activeProfile?.db_name || '';
    const tree = useSchemaStore(state => state.trees[`${activeProfile?.name || ''}:${dbName}`]);
    const index = useFieldIndexStore(state => state.entries[`${connectionID}:${dbName}`]);
    const [loadFailed, setLoadFailed] = React.useState(false);
    const [contextMenu, setContextMenu] = React.useState<ItemContextMenu | null>(null);

    React.useEffect(() => {
        if (!isConnected || !connectionID || !dbName || !tree) return;
        setLoadFailed(false);
        loadIndex(connectionID, dbName, tree).catch(error => {
            setLoadFailed(true);
            toast.error(`Failed to index columns: ${getErrorMessage(error)}`);
        });
    }, [connectionID, dbName, isConnected, loadIndex, toast, tree]);

    const kinds = React.useMemo(() => buildKindLookup(tree), [tree]);
    const rows = React.useMemo(() => matchFields(index?.columns ?? [], query), [index, query]);

    const { runItemAction } = useContextSearchMenuActions({
        driver: activeProfile?.driver,
        connectionID: activeProfile?.id,
        dbName: activeProfile?.db_name,
        environmentKey: activeEnvironmentKey,
        addTab,
        onClose,
        toast,
    });

    const emptyMessage = (() => {
        if (!isConnected || !activeProfile) return 'No active connection';
        if (!tree) return 'No schema loaded';
        if (loadFailed) return 'Could not read columns';
        if (!index) return 'Indexing columns...';
        if (!query.trim()) return 'Type a field name, e.g. user_id';
        return `No table has a field matching "${query}"`;
    })();

    return (
        <>
            <CommandEmpty>{emptyMessage}</CommandEmpty>
            {rows.map(row => {
                const item = toSearchItem(row, kinds.get(`${row.schema}.${row.table}`) ?? 'table');
                const shown = row.columns.slice(0, MAX_COLUMNS_SHOWN);
                const hidden = row.columns.length - shown.length;
                return (
                    <PaletteItem
                        key={item.id}
                        value={`${item.qualifiedName} ${KIND_LABEL[item.kind]} field`}
                        onSelect={() => {
                            void runItemAction(item, 'browse');
                        }}
                        onContextMenu={event => {
                            event.preventDefault();
                            event.stopPropagation();
                            setContextMenu({ x: event.clientX, y: event.clientY, item });
                        }}
                        tone='primary'
                        icon={KIND_ICON[item.kind]}
                        label={item.name}
                        description={
                            <>
                                {shown.map((column, i) => (
                                    <React.Fragment key={column.Column}>
                                        {i > 0 && ', '}
                                        {highlightMatch(column.Column, query)}
                                        {row.columns.length === 1 && ` · ${column.DataType}`}
                                    </React.Fragment>
                                ))}
                                {hidden > 0 && ` +${hidden}`}
                            </>
                        }
                        meta={
                            <span className='text-label text-muted-foreground'>{item.schema}</span>
                        }
                    />
                );
            })}

            <SearchResultContextMenu
                open={Boolean(contextMenu)}
                position={contextMenu ? { x: contextMenu.x, y: contextMenu.y } : null}
                item={contextMenu?.item ?? null}
                onOpenChange={open => {
                    if (!open) setContextMenu(null);
                }}
                onAction={(item, action: ContextSearchAction) => {
                    setContextMenu(null);
                    void runItemAction(item, action);
                }}
            />
        </>
    );
};

export const fieldMode: SearchModeDescriptor = {
    id: 'field',
    prefix: '@field',
    description: 'Find tables by a column name',
    placeholder: 'Type a field name to find tables that have it, esc to close',
    dialogTitle: 'Field search',
    Results: FieldResults,
};
