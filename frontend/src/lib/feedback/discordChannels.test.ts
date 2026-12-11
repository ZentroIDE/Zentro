// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import { discordFeedbackUrl } from './discordChannels';

describe('discordFeedbackUrl', () => {
    it('reads and trims the configured link', () => {
        expect(
            discordFeedbackUrl({ VITE_DISCORD_FEEDBACK_URL: ' https://discord.gg/zentro ' }),
        ).toBe('https://discord.gg/zentro');
    });

    it('treats missing or non-string values as not configured', () => {
        expect(discordFeedbackUrl({})).toBe('');
        expect(discordFeedbackUrl({ VITE_DISCORD_FEEDBACK_URL: 42 })).toBe('');
    });
});
