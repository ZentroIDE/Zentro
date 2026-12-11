// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';

import { KIND_LABEL, type SearchItem } from '../../../lib/contextSearchTemplates';
import { PaletteItem } from '../../ui';
import { KIND_ICON } from './kindIcons';

interface SearchResultRowProps {
    item: SearchItem;
    onSelect: (item: SearchItem) => void;
    onContextMenu?: (event: React.MouseEvent<HTMLDivElement>, item: SearchItem) => void;
}

export const SearchResultRow: React.FC<SearchResultRowProps> = React.memo(
    ({ item, onSelect, onContextMenu }) => (
        <PaletteItem
            value={`${item.qualifiedName} ${KIND_LABEL[item.kind]} ${item.schema}`}
            onSelect={() => onSelect(item)}
            onContextMenu={event => onContextMenu?.(event, item)}
            tone='primary'
            icon={KIND_ICON[item.kind]}
            label={item.name}
            meta={
                <>
                    <span className='text-label uppercase tracking-wide text-muted-foreground'>
                        {KIND_LABEL[item.kind]}
                    </span>
                    <span className='text-label text-muted-foreground'>{item.schema}</span>
                </>
            }
        />
    ),
);
