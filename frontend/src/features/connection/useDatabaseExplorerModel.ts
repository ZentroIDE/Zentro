// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useMemo, useRef } from 'react';
import { getApiGateway } from '../../platform/apiGatewayRuntime';
import { unwrapOrThrow } from '../../shared/kernel';
import { type SchemaLoadProgress, type SchemaNode, useSchemaStore } from '../../stores/schemaStore';
import { useDatabaseExplorerUiStore } from '../../stores/databaseExplorerUiStore';
import { onSchemaLoaded } from '../../lib/events';
import { getDriverCategoryDefinitions } from './databaseExplorerCategoryRegistry';
import { buildCategoryTree, buildDatabaseExplorerPersistKey } from './databaseExplorerModel';
import type { CategoryGroupNode } from './databaseExplorerTypes';

const MAX_SCHEMA_LOAD_ATTEMPTS = 3;

interface UseDatabaseExplorerModelArgs {
    profileName: string;
    dbName: string;
    driver: string;
    filter: string;
    fuzzyMatch: boolean;
}

interface UseDatabaseExplorerModelResult {
    schemaKey: string;
    treePersistKey: string;
    categories: CategoryGroupNode[];
    isLoading: boolean;
    /** Per-category progress of the load in flight; undefined once the tree is complete. */
    loadProgress: SchemaLoadProgress | undefined;
    hasLoadedSchemas: boolean;
    loadFailed: boolean;
    isFiltering: boolean;
    isCategoryExpanded: (categoryKey: string) => boolean;
    isSchemaExpanded: (categoryKey: string, schemaName: string) => boolean;
    toggleCategory: (categoryKey: string) => void;
    toggleSchema: (categoryKey: string, schemaName: string) => void;
}

export function useDatabaseExplorerModel({
    profileName,
    dbName,
    driver,
    filter,
    fuzzyMatch,
}: UseDatabaseExplorerModelArgs): UseDatabaseExplorerModelResult {
    const schemaKey = `${profileName}:${dbName}`;
    const treePersistKey = buildDatabaseExplorerPersistKey(profileName, dbName, driver);
    const completeSchemas = useSchemaStore(state => state.trees[schemaKey]);
    const partialSchemas = useSchemaStore(state => state.partialTrees[schemaKey]);
    const loadProgress = useSchemaStore(state => state.loadProgress[schemaKey]);
    const schemas = completeSchemas ?? partialSchemas;
    const isLoading = useSchemaStore(state => state.loadingKeys.has(schemaKey));
    const setTree = useSchemaStore(state => state.setTree);
    const setLoading = useSchemaStore(state => state.setLoading);
    const beginLoad = useSchemaStore(state => state.beginLoad);
    const ensureDefaults = useDatabaseExplorerUiStore(state => state.ensureDefaults);
    const toggleCategoryState = useDatabaseExplorerUiStore(state => state.toggleCategory);
    const toggleSchemaState = useDatabaseExplorerUiStore(state => state.toggleSchema);
    const treeState = useDatabaseExplorerUiStore(state => state.treeStateByKey[treePersistKey]);

    const definitions = useMemo(() => getDriverCategoryDefinitions(driver), [driver]);
    const categories = useMemo(
        () =>
            buildCategoryTree({
                schemas: schemas as SchemaNode[] | undefined,
                definitions,
                filter,
                fuzzyMatch,
                includeEmptyCategories: true,
            }),
        [schemas, definitions, filter, fuzzyMatch],
    );
    const isFiltering = filter.trim().length > 0;
    const loadAttemptsRef = useRef<Record<string, number>>({});
    const loadFailed =
        !completeSchemas &&
        !isLoading &&
        (loadAttemptsRef.current[schemaKey] ?? 0) >= MAX_SCHEMA_LOAD_ATTEMPTS;

    useEffect(() => {
        ensureDefaults(treePersistKey, 'tables');
    }, [ensureDefaults, treePersistKey]);

    useEffect(() => {
        const unsub = onSchemaLoaded(payload => {
            if (payload.profileName === profileName && payload.dbName === dbName) {
                setTree(profileName, dbName, payload.schemas);
            }
        });
        return () => unsub();
    }, [dbName, profileName, setTree]);

    // A failed load clears `isLoading`, which re-runs this effect; without a
    // cap that refetches forever. Counts reset when the explorer remounts
    // (disconnect/reconnect) or the load succeeds; Refresh stays manual.
    useEffect(() => {
        if (completeSchemas) {
            loadAttemptsRef.current[schemaKey] = 0;
            return;
        }
        if (isLoading) return;
        if ((loadAttemptsRef.current[schemaKey] ?? 0) >= MAX_SCHEMA_LOAD_ATTEMPTS) return;
        if (!beginLoad(profileName, dbName)) return;
        loadAttemptsRef.current[schemaKey] = (loadAttemptsRef.current[schemaKey] ?? 0) + 1;
        getApiGateway()
            .schema.fetchDatabaseSchema(profileName, dbName)
            .then(unwrapOrThrow)
            .catch(() => {
                setLoading(profileName, dbName, false);
            });
    }, [dbName, isLoading, profileName, schemaKey, completeSchemas, beginLoad, setLoading]);

    const isCategoryExpanded = (categoryKey: string) => {
        if (isFiltering) return true;
        return Boolean(treeState?.expandedCategories.includes(categoryKey));
    };

    const isSchemaExpanded = (categoryKey: string, schemaName: string) => {
        if (isFiltering) return true;
        const expandedSchemas = treeState?.expandedSchemasByCategory[categoryKey] || [];
        return expandedSchemas.includes(schemaName);
    };

    const toggleCategory = (categoryKey: string) => {
        toggleCategoryState(treePersistKey, categoryKey);
    };

    const toggleSchema = (categoryKey: string, schemaName: string) => {
        toggleSchemaState(treePersistKey, categoryKey, schemaName);
    };

    return {
        schemaKey,
        treePersistKey,
        categories,
        isLoading,
        loadProgress: completeSchemas ? undefined : loadProgress,
        hasLoadedSchemas: Boolean(schemas),
        loadFailed,
        isFiltering,
        isCategoryExpanded,
        isSchemaExpanded,
        toggleCategory,
        toggleSchema,
    };
}
