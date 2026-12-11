// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { Bug } from 'lucide-react';
import { SettingsClasses } from './SettingsStyles';
import { SettingsSectionHeader } from './SettingsSectionHeader';
import { SettingAction } from './SettingItem';
import { Button } from '../../ui';
import { showFeedbackPrompt } from '../../../features/app-runtime/FeedbackPrompt';

/** Dev-only section (see SettingsView's `import.meta.env.DEV` gate) for
 *  manually exercising flows that are otherwise gated behind real usage
 *  (e.g. the feedback prompt's 5-launch/once-ever gate). */
export const SettingsDebug: React.FC = () => {
    return (
        <div className={SettingsClasses.section}>
            <SettingsSectionHeader
                icon={Bug}
                title='Debug'
                description='Dev-build-only tools for exercising gated flows without waiting on real triggers.'
            />
            <div className={SettingsClasses.sectionContent}>
                <SettingAction
                    title='Feedback prompt'
                    description='Shows the feedback prompt immediately, bypassing the launch-count gate.'
                >
                    <Button
                        type='button'
                        variant='default'
                        size='default'
                        onClick={() => showFeedbackPrompt()}
                    >
                        Test feedback prompt
                    </Button>
                </SettingAction>
            </div>
        </div>
    );
};
