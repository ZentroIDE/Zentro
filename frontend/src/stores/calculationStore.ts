// SPDX-License-Identifier: GPL-3.0-only

import { create } from 'zustand';
import type { StatValue } from '../lib/columnStats';

export interface CalculationColumn {
    name: string;
    dataType: string;
    values: StatValue[];
}

interface CalculationState {
    /** The result grid's selected cells, grouped by column. Empty when nothing is selected. */
    columns: CalculationColumn[];
    setColumns: (columns: CalculationColumn[]) => void;
}

export const useCalculationStore = create<CalculationState>(set => ({
    columns: [],
    setColumns: columns => set({ columns }),
}));
