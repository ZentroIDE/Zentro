// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';
import { approvalHelp, approveEnabled, changeFriction } from './changeFriction';

describe('changeFriction', () => {
    it('lets free plans approve with one click even on production', () => {
        const friction = changeFriction({
            env: 'pro',
            requiresTypedConfirm: true,
            cooldownSeconds: 3,
            canTypeToConfirm: false,
            canCooldown: false,
        });
        expect(friction.requireTypedConfirm).toBe(false);
        expect(friction.cooldownSeconds).toBe(0);
        expect(
            approveEnabled({ friction, confirmation: '', env: 'pro', cooldownRemainingMs: 3000 }),
        ).toBe(true);
    });

    it('requires the env name and cooldown on pro when the plan has those features', () => {
        const friction = changeFriction({
            env: 'pro',
            requiresTypedConfirm: false,
            cooldownSeconds: 3,
            canTypeToConfirm: true,
            canCooldown: true,
        });
        expect(friction.requireTypedConfirm).toBe(true);
        expect(friction.cooldownSeconds).toBe(3);
        expect(
            approveEnabled({ friction, confirmation: 'dev', env: 'pro', cooldownRemainingMs: 0 }),
        ).toBe(false);
        expect(
            approveEnabled({
                friction,
                confirmation: 'pro',
                env: 'pro',
                cooldownRemainingMs: 1500,
            }),
        ).toBe(false);
        expect(
            approveEnabled({ friction, confirmation: 'pro', env: 'pro', cooldownRemainingMs: 0 }),
        ).toBe(true);
    });

    it('uses one click on dev', () => {
        const friction = changeFriction({
            env: 'dev',
            requiresTypedConfirm: false,
            cooldownSeconds: 0,
            canTypeToConfirm: true,
            canCooldown: true,
        });
        expect(friction.requireTypedConfirm).toBe(false);
        expect(
            approveEnabled({ friction, confirmation: '', env: 'dev', cooldownRemainingMs: 0 }),
        ).toBe(true);
    });
});

describe('approvalHelp', () => {
    const friction = { requireTypedConfirm: true, cooldownSeconds: 3 };
    it('lists what still blocks Approve', () => {
        const lines = approvalHelp({
            env: 'pro',
            friction,
            confirmation: '',
            cooldownRemainingMs: 2100,
            impactUnavailable: true,
        });
        expect(lines).toHaveLength(3);
        expect(lines[0]).toContain('Type pro');
        expect(lines[1]).toContain('3s');
    });
    it('is empty when nothing is left to do', () => {
        expect(
            approvalHelp({
                env: 'dev',
                friction: { requireTypedConfirm: false, cooldownSeconds: 0 },
                confirmation: '',
                cooldownRemainingMs: 0,
                impactUnavailable: false,
            }),
        ).toEqual([]);
    });
});
