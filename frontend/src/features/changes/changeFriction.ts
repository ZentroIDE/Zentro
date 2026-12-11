// SPDX-License-Identifier: GPL-3.0-only

export type ChangeFriction = {
    requireTypedConfirm: boolean;
    cooldownSeconds: number;
};

export function changeFriction(opts: {
    env: string;
    requiresTypedConfirm: boolean;
    cooldownSeconds: number;
    canTypeToConfirm: boolean;
    canCooldown: boolean;
}): ChangeFriction {
    const pro = opts.env.toLowerCase() === 'pro';
    return {
        requireTypedConfirm: opts.canTypeToConfirm && (pro || opts.requiresTypedConfirm),
        cooldownSeconds: pro && opts.canCooldown ? Math.max(opts.cooldownSeconds, 3) : 0,
    };
}

export function approveEnabled(opts: {
    friction: ChangeFriction;
    confirmation: string;
    env: string;
    cooldownRemainingMs: number;
}): boolean {
    if (
        opts.friction.requireTypedConfirm &&
        opts.confirmation.trim().toLowerCase() !== opts.env.toLowerCase()
    ) {
        return false;
    }
    if (opts.friction.cooldownSeconds > 0 && opts.cooldownRemainingMs > 0) {
        return false;
    }
    return true;
}

/** What the reviewer must still do before Approve works, or should know first.
 *  One short line each, in the order they matter. */
export function approvalHelp(opts: {
    env: string;
    friction: ChangeFriction;
    confirmation: string;
    cooldownRemainingMs: number;
    impactUnavailable: boolean;
}): string[] {
    const help: string[] = [];
    if (
        opts.friction.requireTypedConfirm &&
        opts.confirmation.trim().toLowerCase() !== opts.env.toLowerCase()
    ) {
        help.push(`Type ${opts.env} in the box below to unlock Approve.`);
    }
    if (opts.friction.cooldownSeconds > 0 && opts.cooldownRemainingMs > 0) {
        help.push(
            `Read the change first: Approve unlocks in ${Math.ceil(opts.cooldownRemainingMs / 1000)}s.`,
        );
    }
    if (opts.impactUnavailable) {
        help.push(
            'The row count is unknown: check the SQL and its values yourself before approving.',
        );
    }
    return help;
}
