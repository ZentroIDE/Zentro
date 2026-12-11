// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import type { RowKey } from '../types';

export interface ForeignKeyLinks {
    /** Column name → "schema.table (constraint)" for each column that starts a foreign key. */
    labels: ReadonlyMap<string, string>;
    navigate: (rowKey: RowKey, column: string) => void;
}

/**
 * Which columns are foreign keys and how to follow them. Held in context, like the image marks,
 * so each cell reads a map entry instead of the grid threading props through every row.
 */
export const ForeignKeyLinksContext = React.createContext<ForeignKeyLinks | null>(null);

export function useForeignKeyLink(columnKey: string, rowKey: RowKey) {
    const links = React.useContext(ForeignKeyLinksContext);
    const label = links?.labels.get(columnKey);
    const navigate = links?.navigate;
    return React.useMemo(
        () => (label && navigate ? { label, go: () => navigate(rowKey, columnKey) } : null),
        [columnKey, label, navigate, rowKey],
    );
}
