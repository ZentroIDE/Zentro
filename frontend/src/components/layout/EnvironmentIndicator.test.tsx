// SPDX-License-Identifier: GPL-3.0-only

import React from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EnvironmentIndicator } from './EnvironmentIndicator';
import { useEnvironmentIndicatorStore } from '../../stores/environmentIndicatorStore';

describe('EnvironmentIndicator', () => {
    beforeEach(() => {
        useEnvironmentIndicatorStore.setState({ style: 'ring' });
    });

    it('draws nothing for development or an unknown environment', () => {
        const dev = render(<EnvironmentIndicator environmentKey='dev' />);
        expect(screen.queryByTestId('environment-indicator')).not.toBeInTheDocument();
        dev.unmount();
        render(<EnvironmentIndicator environmentKey={null} />);
        expect(screen.queryByTestId('environment-indicator')).not.toBeInTheDocument();
    });

    it('draws an inset ring in the environment colour by default', () => {
        render(<EnvironmentIndicator environmentKey='pro' />);
        const layer = screen.getByTestId('environment-indicator');
        expect(layer).toHaveAttribute('data-style', 'ring');
        expect(layer.style.boxShadow).toContain('--env-ring-pro');
    });

    it('draws a soft inset glow when the style is glow', () => {
        useEnvironmentIndicatorStore.setState({ style: 'glow' });
        render(<EnvironmentIndicator environmentKey='sta' />);
        const layer = screen.getByTestId('environment-indicator');
        expect(layer).toHaveAttribute('data-style', 'glow');
        // jsdom accepts a malformed shadow, so pin the token boundary: "0var(" is invalid CSS
        // and makes the browser drop the whole declaration (the glow vanishes).
        expect(layer.style.boxShadow).toMatch(/\s0 var\(--env-glow-sta\)$/);
    });
});
