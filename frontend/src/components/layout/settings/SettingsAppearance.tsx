// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { Laptop } from 'lucide-react';
import { SettingsClasses } from './SettingsStyles';
import { SettingsSectionHeader } from './SettingsSectionHeader';
import { SettingField, SettingGroupTitle, SettingToggle } from './SettingItem';
import { useFocusModeStore, type FocusTabsMode } from '../../../stores/focusModeStore';
import { useThemePresets } from '../../../lib/theme/themePresetRegistry';
import type { EnvironmentIndicatorStyle } from '../../../stores/environmentIndicatorStore';
import {
    Input,
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectSeparator,
    SelectTrigger,
    SelectValue,
} from '../../ui';

interface Props {
    theme: string;
    onThemeChange: (val: string) => void;
    resolvedTheme: 'light' | 'dark';
    indicatorStyle: EnvironmentIndicatorStyle;
    onIndicatorStyleChange: (val: EnvironmentIndicatorStyle) => void;
    fontSize: number;
    onFontSizeChange: (val: number) => void;
    minimap: boolean;
    onMinimapChange: (val: boolean) => void;
    errorLens: boolean;
    onErrorLensChange: (val: boolean) => void;
    editorFocusMode: boolean;
    onEditorFocusModeChange: (val: boolean) => void;
    editorFocusWidth: number;
    onEditorFocusWidthChange: (val: number) => void;
    fontFamily: string;
    onFontFamilyChange: (val: string) => void;
    monoFamily: string;
    onMonoFamilyChange: (val: string) => void;
    themePresetLight: string;
    themePresetDark: string;
    onThemePresetChange: (appearance: 'light' | 'dark', presetId: string) => void;
}

export const SettingsAppearance: React.FC<Props> = ({
    theme,
    onThemeChange,
    resolvedTheme,
    indicatorStyle,
    onIndicatorStyleChange,
    fontSize,
    onFontSizeChange,
    minimap,
    onMinimapChange,
    errorLens,
    onErrorLensChange,
    editorFocusMode,
    onEditorFocusModeChange,
    editorFocusWidth,
    onEditorFocusWidthChange,
    fontFamily,
    onFontFamilyChange,
    monoFamily,
    onMonoFamilyChange,
    themePresetLight,
    themePresetDark,
    onThemePresetChange,
}) => {
    const focus = useFocusModeStore();
    const presets = useThemePresets();
    const lightPresets = presets.filter(preset => preset.appearance === 'light');
    const darkPresets = presets.filter(preset => preset.appearance === 'dark');
    const activePresetId = resolvedTheme === 'dark' ? themePresetDark : themePresetLight;
    const followsSystem = theme === 'system';

    const handleThemeSelect = (presetId: string) => {
        const preset = presets.find(item => item.id === presetId);
        if (!preset) return;
        // onThemePresetChange commits both the preset and its light/dark family
        // in a single save — calling onThemeChange too would fire a second,
        // racing read-modify-write of the whole preferences object.
        onThemePresetChange(preset.appearance, presetId);
    };
    return (
        <div className={SettingsClasses.section}>
            <SettingsSectionHeader
                icon={Laptop}
                title='Appearance'
                description='Customize the visual personality of your project context.'
            />
            <div className={SettingsClasses.sectionContent}>
                <SettingToggle
                    title='Follow System Theme'
                    description='Automatically switch between light and dark based on your OS setting.'
                    checked={followsSystem}
                    onCheckedChange={checked => onThemeChange(checked ? 'system' : resolvedTheme)}
                />

                <SettingField label='Theme' helperText='Pick a color theme in one step.'>
                    <Select
                        value={activePresetId}
                        onValueChange={handleThemeSelect}
                        disabled={followsSystem}
                    >
                        <SelectTrigger variant='outline'>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectGroup>
                                <SelectLabel>Light themes</SelectLabel>
                                {lightPresets.map(preset => (
                                    <SelectItem key={preset.id} value={preset.id}>
                                        {preset.label}
                                    </SelectItem>
                                ))}
                            </SelectGroup>
                            <SelectSeparator />
                            <SelectGroup>
                                <SelectLabel>Dark themes</SelectLabel>
                                {darkPresets.map(preset => (
                                    <SelectItem key={preset.id} value={preset.id}>
                                        {preset.label}
                                    </SelectItem>
                                ))}
                            </SelectGroup>
                        </SelectContent>
                    </Select>
                </SettingField>

                <SettingField
                    label='Environment Indicator'
                    helperText='How the window edge shows staging and production. Ring is a sharp outline; glow is a soft shadow that fades inward.'
                >
                    <Select
                        value={indicatorStyle}
                        onValueChange={val =>
                            onIndicatorStyleChange(val as EnvironmentIndicatorStyle)
                        }
                    >
                        <SelectTrigger variant='outline'>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value='ring'>Ring</SelectItem>
                            <SelectItem value='glow'>Glow</SelectItem>
                        </SelectContent>
                    </Select>
                </SettingField>

                <SettingField label='Interface Font' helperText="The app's UI font.">
                    <Select value={fontFamily} onValueChange={onFontFamilyChange}>
                        <SelectTrigger variant='outline'>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value='system'>System Default</SelectItem>
                            <SelectItem value='inter'>Inter</SelectItem>
                        </SelectContent>
                    </Select>
                </SettingField>

                <SettingField
                    label='Editor Font'
                    helperText='Monospace font used in the SQL editor.'
                >
                    <Select value={monoFamily} onValueChange={onMonoFamilyChange}>
                        <SelectTrigger variant='outline'>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value='system'>System Monospace</SelectItem>
                            <SelectItem value='cascadia'>Cascadia Code</SelectItem>
                            <SelectItem value='jetbrains'>JetBrains Mono</SelectItem>
                            <SelectItem value='firaCode'>Fira Code</SelectItem>
                        </SelectContent>
                    </Select>
                </SettingField>

                <SettingField
                    label='Editor Text Size'
                    helperText='Adjust for optimal code readability.'
                >
                    <div className='flex items-center gap-4'>
                        <Input
                            className='max-w-30'
                            type='number'
                            min={8}
                            size='sm'
                            max={48}
                            value={fontSize}
                            onChange={e => onFontSizeChange(parseInt(e.target.value) || 14)}
                        />
                        <span className='text-small text-muted-foreground'>Pixels</span>
                    </div>
                </SettingField>

                <SettingToggle
                    title='Editor Minimap'
                    description='Show a thumbnail overview of the file on the right side of the editor.'
                    checked={minimap}
                    onCheckedChange={onMinimapChange}
                />

                <SettingToggle
                    title='Inline Diagnostics'
                    description='Show error and warning messages at the end of the affected line, like the Error Lens extension.'
                    checked={errorLens}
                    onCheckedChange={onErrorLensChange}
                />

                <SettingToggle
                    title='Editor Focus Mode'
                    description='Center the editor at a fixed width for distraction-free editing.'
                    checked={editorFocusMode}
                    onCheckedChange={onEditorFocusModeChange}
                />

                <SettingField
                    label='Focus Width'
                    helperText='Max width of the editor when focus mode is on.'
                >
                    <div className='flex items-center gap-4'>
                        <Input
                            className='max-w-30'
                            type='number'
                            min={400}
                            max={2400}
                            size='sm'
                            disabled={!editorFocusMode}
                            value={editorFocusWidth}
                            onChange={e =>
                                onEditorFocusWidthChange(parseInt(e.target.value) || 900)
                            }
                        />
                        <span className='text-small text-muted-foreground'>Pixels</span>
                    </div>
                </SettingField>

                <SettingGroupTitle
                    title='Focus Mode'
                    description='What Focus Mode hides. Everything hidden stays reachable from the command palette.'
                />
                <SettingToggle
                    title='Show Line Numbers'
                    description='Keep line numbers in the editor gutter.'
                    checked={focus.showLineNumbers}
                    onCheckedChange={value => focus.setOption('showLineNumbers', value)}
                />
                <SettingToggle
                    title='Hide Editor Toolbar'
                    description='Hide the run, format and template buttons above the editor.'
                    checked={focus.hideEditorToolbar}
                    onCheckedChange={value => focus.setOption('hideEditorToolbar', value)}
                />
                <SettingToggle
                    title='Hide Status Bar'
                    description='Hide the status bar at the bottom of the window.'
                    checked={focus.hideStatusBar}
                    onCheckedChange={value => focus.setOption('hideStatusBar', value)}
                />
                <SettingToggle
                    title='Hide Toolbar Left Actions'
                    description='Hide the view mode, reload, scripts and branch buttons.'
                    checked={focus.hideToolbarLeft}
                    onCheckedChange={value => focus.setOption('hideToolbarLeft', value)}
                />
                <SettingToggle
                    title='Hide Toolbar Right Actions'
                    description='Hide the plan, update, settings and panel toggle buttons. Window controls stay.'
                    checked={focus.hideToolbarRight}
                    onCheckedChange={value => focus.setOption('hideToolbarRight', value)}
                />
                <SettingField
                    label='Show Tabs'
                    helperText='Whether Focus Mode shows all editor tabs, only the active one, or none.'
                >
                    <Select
                        value={focus.showTabs}
                        onValueChange={value => focus.setOption('showTabs', value as FocusTabsMode)}
                    >
                        <SelectTrigger variant='outline' className='max-w-48'>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value='multiple'>Multiple</SelectItem>
                            <SelectItem value='single'>Single</SelectItem>
                            <SelectItem value='none'>None</SelectItem>
                        </SelectContent>
                    </Select>
                </SettingField>
            </div>
        </div>
    );
};
