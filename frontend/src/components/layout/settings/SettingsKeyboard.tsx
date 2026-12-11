// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { Keyboard } from 'lucide-react';
import { SettingsClasses } from './SettingsStyles';
import { SettingsSectionHeader } from './SettingsSectionHeader';
import { SettingToggle } from './SettingItem';

interface Props {
    vimMode: boolean;
    onVimModeChange: (val: boolean) => void;
}

export const SettingsKeyboard: React.FC<Props> = ({ vimMode, onVimModeChange }) => (
    <div className={SettingsClasses.section}>
        <SettingsSectionHeader
            icon={Keyboard}
            title='Keyboard'
            description='How keys behave outside the SQL editor.'
        />
        <div className={SettingsClasses.sectionContent}>
            <SettingToggle
                title='Vim mode'
                description='Adds single-letter navigation inside focus zones, such as h/l, x, r and 1-9 on the tab strip (Alt+Shift+T). Off by default so typing is never intercepted; arrow keys, Home/End, Enter and Esc work either way.'
                checked={vimMode}
                onCheckedChange={onVimModeChange}
            />
        </div>
    </div>
);
