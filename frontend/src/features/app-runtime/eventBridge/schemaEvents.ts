// SPDX-License-Identifier: GPL-3.0-only

import {
    onSchemaCategory,
    onSchemaCategoryError,
    onSchemaDatabases,
    onSchemaError,
    onSchemaLoaded,
    onSchemaSkeleton,
} from '../../../lib/events';
import { useSchemaStore } from '../../../stores/schemaStore';
import { appLogger } from '../../../lib/logger';
import { notifyImportantError, type EventBridgeToast, type Unsubscribe } from './shared';

export interface SchemaEventDeps {
    toast: EventBridgeToast;
    setDatabases: (databases: string[]) => void;
}

// Schema tree loading events.
export function subscribeSchemaEvents(deps: SchemaEventDeps): Unsubscribe[] {
    const { toast, setDatabases } = deps;

    return [
        onSchemaDatabases(data => {
            appLogger.info('schema databases', data);
            setDatabases(data.databases ?? []);
        }),
        onSchemaError(data => {
            appLogger.warn('schema error', data);
            useSchemaStore.getState().setLoading(data.profileName, data.dbName, false);
            if (data.cancelled) return;
            notifyImportantError(
                toast.error,
                `Failed to load schema for ${data.dbName}: ${data.error}`,
                {
                    important: true,
                    source: 'system.schema',
                    dedupeKey: `schema-error:${data.profileName}:${data.dbName}`,
                },
            );
        }),
        onSchemaSkeleton(data => {
            useSchemaStore
                .getState()
                .applySkeleton(
                    data.profileName,
                    data.dbName,
                    data.epoch,
                    data.schemas ?? [],
                    data.supportedCategories ?? [],
                );
        }),
        onSchemaCategory(data => {
            useSchemaStore
                .getState()
                .mergeCategory(
                    data.profileName,
                    data.dbName,
                    data.epoch,
                    data.categories ?? [],
                    data.schemas ?? [],
                );
        }),
        onSchemaCategoryError(data => {
            appLogger.warn('schema category error', data);
            useSchemaStore
                .getState()
                .markCategoryError(
                    data.profileName,
                    data.dbName,
                    data.epoch,
                    data.categories ?? [],
                );
        }),
        onSchemaLoaded(data => {
            useSchemaStore.getState().setTree(data.profileName, data.dbName, data.schemas);
        }),
    ];
}
