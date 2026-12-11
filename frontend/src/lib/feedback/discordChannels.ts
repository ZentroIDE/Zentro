// SPDX-License-Identifier: GPL-3.0-only

/** The invite link to the Discord feedback forum. It comes from the build environment
 *  (VITE_DISCORD_FEEDBACK_URL), never from source: a Community Edition build that sets
 *  none simply has no Discord entries. Posts are sorted by OS with forum tags. */
export function discordFeedbackUrl(env: Record<string, unknown>): string {
    const value = env.VITE_DISCORD_FEEDBACK_URL;
    return typeof value === 'string' ? value.trim() : '';
}

/** Empty string when not configured. */
export const DISCORD_FEEDBACK_URL = discordFeedbackUrl(import.meta.env);
