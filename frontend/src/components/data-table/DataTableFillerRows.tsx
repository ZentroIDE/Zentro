// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';

import { Spinner } from '../ui';

/** Stands in for the rows the virtualizer is not rendering above or below the window. */
export const DataTableScrollSpacer: React.FC<{
    colSpan: number;
    height: number;
    rowHeight: number;
    /** The first row the spacer stands in for is an odd (tinted) one, so shift the
     *  skeleton's zebra by a row to stay in phase with the real rows. */
    startsTinted: boolean;
}> = ({ colSpan, height, rowHeight, startsTinted }) => (
    <tr aria-hidden>
        <td
            colSpan={colSpan}
            className='rt-scroll-spacer'
            style={{
                height,
                backgroundPositionY: startsTinted ? `-${rowHeight}px` : undefined,
            }}
        />
    </tr>
);

/** A virtual slot with no loaded row behind it: evicted above, or not fetched yet below. */
export const DataTablePlaceholderRow: React.FC<{
    colSpan: number;
    rowHeight: number;
    isEvicted: boolean;
    isFetchingMore: boolean;
}> = ({ colSpan, rowHeight, isEvicted, isFetchingMore }) => (
    <tr style={{ height: rowHeight }}>
        <td colSpan={colSpan} className='rt-placeholder-cell'>
            {isEvicted ? (
                <span className='rt-loading-row'>Earlier rows released from memory</span>
            ) : isFetchingMore ? (
                <span className='rt-loading-row'>
                    <Spinner size={11} tone='primary' />
                    <span>Loading more rows...</span>
                </span>
            ) : null}
        </td>
    </tr>
);
