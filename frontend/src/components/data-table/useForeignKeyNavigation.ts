// SPDX-License-Identifier: GPL-3.0-only

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useConnectionStore } from '../../stores/connectionStore';
import { useEditorStore } from '../../stores/editorStore';
import { useEnvironmentStore } from '../../stores/environmentStore';
import { useSchemaStore } from '../../stores/schemaStore';
import type { PinnedConnection } from '../../stores/editor/types';
import type { models } from '../../../wailsjs/go/models';
import { emitCommand } from '../../lib/commandBus';
import { DOM_EVENT } from '../../lib/constants';
import { unquoteIdentifier } from '../../lib/dataEditing';
import { parseTableTarget } from '../../lib/tableTargets';
import { createTableTab } from '../../lib/tabFactory';
import {
    buildReferencedRowFilter,
    groupOutgoingForeignKeys,
    type OutgoingForeignKey,
} from '../../lib/relationships/fkNavigation';
import { useToast } from '../layout/Toast';

const NO_FOREIGN_KEYS = new Map<string, OutgoingForeignKey>();

/** The row a jump starts from: the values of one result row and what describes them. */
export interface ForeignKeyJumpSource {
    columns: readonly string[];
    row: ReadonlyArray<string | null | undefined>;
    columnDefs?: ReadonlyArray<models.ColumnDef | undefined>;
}

/**
 * Foreign keys of a table, and the jump to the row each one points at. `tableName` may be
 * quoted, as the result panel passes it. The connection is the active tab's pinned one (table
 * tabs) or the ambient one (query tabs).
 */
export function useForeignKeyNavigation(tableName: string | undefined) {
    const { toast } = useToast();
    const addTab = useEditorStore(state => state.addTab);
    const pinned = useEditorStore(state => {
        const group = state.groups.find(g => g.id === state.activeGroupId);
        return group?.tabs.find(tab => tab.id === group.activeTabId)?.connection;
    });
    const profile = useConnectionStore(state => state.activeProfile);
    const environmentKey = useEnvironmentStore(state => state.activeEnvironmentKey);
    const fetchRelationships = useSchemaStore(state => state.checkAndFetchRelationships);

    const connection = useMemo<PinnedConnection | undefined>(() => {
        if (pinned) return pinned;
        if (!profile?.id || !profile.db_name || !profile.driver) return undefined;
        return {
            connectionID: profile.id,
            dbName: profile.db_name,
            driver: profile.driver,
            environmentKey: environmentKey || '',
        };
    }, [environmentKey, pinned, profile?.db_name, profile?.driver, profile?.id]);

    const target = tableName ? parseTableTarget(tableName) : null;
    // The result panel hands over a quoted name ("public"."users"); relationships are keyed bare.
    const schema = unquoteIdentifier(target?.schema ?? '');
    const table = unquoteIdentifier(target?.table ?? '');
    const [foreignKeys, setForeignKeys] = useState(NO_FOREIGN_KEYS);

    useEffect(() => {
        if (!connection || !table) {
            setForeignKeys(NO_FOREIGN_KEYS);
            return;
        }
        let cancelled = false;
        void fetchRelationships(connection.connectionID, connection.dbName, schema, table).then(
            relationships => {
                if (!cancelled) {
                    setForeignKeys(groupOutgoingForeignKeys(relationships, schema, table));
                }
            },
        );
        return () => {
            cancelled = true;
        };
    }, [connection, fetchRelationships, schema, table]);

    const openReferencedRow = useCallback(
        (column: string, source: ForeignKeyJumpSource) => {
            const foreignKey = foreignKeys.get(column);
            if (!connection || !foreignKey) return;

            const filter = buildReferencedRowFilter(
                foreignKey,
                source.columns,
                source.row,
                source.columnDefs,
                connection.driver,
            );
            if (!filter.ok) {
                toast.info(filter.reason);
                return;
            }
            const targetName = foreignKey.targetSchema
                ? `${foreignKey.targetSchema}.${foreignKey.targetTable}`
                : foreignKey.targetTable;
            // addTab reuses the target's open tab; a tab that is already loaded needs the filter
            // pushed to it, a new one reads it from its context when it first loads.
            const tabId = addTab(createTableTab(targetName, connection, filter.filter));
            if (tabId) emitCommand(DOM_EVENT.TABLE_APPLY_FILTER, { tabId, filter: filter.filter });
        },
        [addTab, connection, foreignKeys, toast],
    );

    return { foreignKeys, openReferencedRow };
}
