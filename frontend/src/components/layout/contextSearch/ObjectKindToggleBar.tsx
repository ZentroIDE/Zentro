// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import {
    ChevronsDownUp,
    ChevronsUpDown,
    Database,
    ListChevronsDownUp,
    ListChevronsUpDown,
    Minus,
    Plus,
    Rows2,
    Rows4,
} from 'lucide-react';

import {
    KIND_LABEL,
    PRIMARY_VISIBLE_KINDS,
    type ObjectKind,
} from '../../../lib/contextSearchTemplates';
import { Button, Chip } from '../../ui';
import { KIND_ICON } from './kindIcons';

interface ObjectKindToggleBarProps {
    dbName: string;
    showAllKinds: boolean;
    enabledKinds: Set<ObjectKind>;
    onToggleKind: (kind: ObjectKind) => void;
    onToggleShowAllKinds: () => void;
}

export const ObjectKindScopeControls: React.FC<
    Pick<ObjectKindToggleBarProps, 'dbName' | 'showAllKinds' | 'onToggleShowAllKinds'>
> = ({ dbName, showAllKinds, onToggleShowAllKinds }) => (
    <div className='inline-flex shrink-0 items-center gap-1'>
        <span className='text-small text-muted-foreground inline-flex select-all items-center gap-1'>
            {dbName || 'No DB'}
        </span>
        <Button
            type='button'
            variant='ghost'
            size='icon'
            title={showAllKinds ? 'Show fewer object types' : 'Show more object types'}
            onClick={onToggleShowAllKinds}
        >
            {showAllKinds ? <Rows2 size={13} /> : <Rows4 size={13} />}
        </Button>
    </div>
);

export const ObjectKindToggleBar: React.FC<
    Pick<ObjectKindToggleBarProps, 'showAllKinds' | 'enabledKinds' | 'onToggleKind'>
> = ({ showAllKinds, enabledKinds, onToggleKind }) => (
    <div className='px-3 py-1 border-b border-border bg-card flex items-center gap-2 flex-wrap'>
        {(showAllKinds ? (Object.keys(KIND_LABEL) as ObjectKind[]) : PRIMARY_VISIBLE_KINDS).map(
            kind => (
                <Chip
                    key={kind}
                    className='border-none rounded-md'
                    selected={enabledKinds.has(kind)}
                    onClick={() => onToggleKind(kind)}
                >
                    {KIND_ICON[kind]}
                    <span>{KIND_LABEL[kind]}</span>
                </Chip>
            ),
        )}
    </div>
);
