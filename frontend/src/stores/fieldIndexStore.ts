// SPDX-License-Identifier: GPL-3.0-only

import { create } from 'zustand';
import { getApiGateway } from '../platform/apiGatewayRuntime';
import { unwrapOrThrow } from '../shared/kernel';
import type { models } from '../../wailsjs/go/models';
import { COLUMN_CACHE_TTL_MS, type SchemaNode } from './schemaStore';

interface FieldIndexEntry {
    columns: models.ColumnRef[];
    fetchedAt: number;
    // Identity of the schema tree the index was built from: a schema refresh
    // replaces the tree (setTree), which is the signal that DDL may have run.
    tree: SchemaNode[];
}

interface FieldIndexState {
    // Keyed by "connectionID:dbName"
    entries: Partial<Record<string, FieldIndexEntry>>;
    pending: Partial<Record<string, Promise<void>>>;

    /** Fills the index for every schema in `tree` unless a fresh one exists. */
    load: (connectionID: string, dbName: string, tree: SchemaNode[]) => Promise<void>;
}

export const useFieldIndexStore = create<FieldIndexState>((set, get) => ({
    entries: {},
    pending: {},

    load: (connectionID, dbName, tree) => {
        const key = `${connectionID}:${dbName}`;
        const cached = get().entries[key];
        if (cached && cached.tree === tree && Date.now() - cached.fetchedAt < COLUMN_CACHE_TTL_MS) {
            return Promise.resolve();
        }

        const inFlight = get().pending[key];
        if (inFlight) return inFlight;

        const clearPending = () =>
            set(state => {
                const next = { ...state.pending };
                delete next[key];
                return { pending: next };
            });

        // One bulk query per schema. A schema that fails (e.g. no privilege)
        // is skipped so it can't hide matches from the others; only when every
        // schema fails is the error surfaced.
        const request = Promise.allSettled(
            tree.map(schema =>
                getApiGateway()
                    .schema.fetchSchemaColumns(connectionID, dbName, schema.Name)
                    .then(unwrapOrThrow),
            ),
        )
            .then(results => {
                const ok = results.filter(
                    (r): r is PromiseFulfilledResult<models.ColumnRef[]> =>
                        r.status === 'fulfilled',
                );
                if (results.length > 0 && ok.length === 0) {
                    throw (results[0] as PromiseRejectedResult).reason;
                }
                set(state => ({
                    entries: {
                        ...state.entries,
                        [key]: {
                            columns: ok.flatMap(r => r.value ?? []),
                            fetchedAt: Date.now(),
                            tree,
                        },
                    },
                }));
            })
            .finally(clearPending);

        set(state => ({ pending: { ...state.pending, [key]: request } }));
        return request;
    },
}));
