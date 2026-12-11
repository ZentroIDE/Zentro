// SPDX-License-Identifier: GPL-3.0-only

import path from 'node:path';
// check-ui-patterns-lib.mjs is a plain-JS script (see docs/rules/ui-patterns.md)
// shared with the CLI checker and its regression tests; not under this
// project's tsc coverage (tsconfig.node.json's reference is informational —
// the build's own `tsc` step doesn't build it), so this import has no types.
// @ts-expect-error — no type declarations for the shared .mjs checker.
import { analyzeUiPatterns, MIGRATION_DEADLINES } from '../../scripts/check-ui-patterns-lib.mjs';
import type { Plugin, ViteDevServer } from 'vite';

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const SOURCE_ROOT = path.resolve(__dirname, '..', 'src');

interface Violation {
    severity: 'critical' | 'migration';
    rule: string;
    file: string;
    line: number;
    snippet: string;
}

function logSummary(server: ViteDevServer, critical: Violation[], migration: Violation[]) {
    if (critical.length === 0 && migration.length === 0) return;
    const logger = server.config.logger;
    if (critical.length > 0) {
        logger.error(`[ui-patterns] ${critical.length} critical violation(s) — see docs/rules/ui-patterns.md`);
    }
    if (migration.length > 0) {
        logger.warn(`[ui-patterns] ${migration.length} migration warning(s) — see docs/rules/ui-patterns.md`);
    }
}

/**
 * Dev-time enforcement for docs/rules/ui-patterns.md, mirroring
 * scripts/check-ui-patterns.mjs (the same analyzer, so there is exactly one
 * place the rules themselves live). A **critical** rule on the file you just
 * saved shows as a Vite error overlay, same as a real compile error — you
 * see it immediately, in the app, not in a terminal you have to go read.
 * A **migration** rule only logs a warning to the terminal; it doesn't
 * interrupt you, consistent with how it doesn't fail the build either.
 *
 * `npm run build` (and `verify:push`) already run the full, unscoped check
 * via `check:guardrails` — this plugin is purely a faster dev-loop signal,
 * not a second source of truth for what's allowed.
 */
export function uiGuardrailsPlugin(): Plugin {
    return {
        name: 'zentro-ui-guardrails',
        apply: 'serve',

        configureServer(server) {
            const { critical, migration } = analyzeUiPatterns({
                repoRoot: REPO_ROOT,
                sourceRoot: SOURCE_ROOT,
            });
            logSummary(server, critical, migration);
        },

        handleHotUpdate({ file, server }) {
            if (!file.endsWith('.ts') && !file.endsWith('.tsx')) return;
            if (!file.startsWith(SOURCE_ROOT + path.sep)) return;

            const { critical, migration } = analyzeUiPatterns({
                repoRoot: REPO_ROOT,
                sourceRoot: SOURCE_ROOT,
                files: [file],
                scoped: true,
            });
            logSummary(server, critical, migration);

            if (critical.length === 0) return;

            const first = critical[0] as Violation;
            server.ws.send({
                type: 'error',
                err: {
                    message:
                        `[ui-patterns] ${first.rule}\n${first.snippet}\n\n` +
                        `${critical.length > 1 ? `+${critical.length - 1} more in this file. ` : ''}` +
                        'See docs/rules/ui-patterns.md. Suppress a specific line with ' +
                        '`// ui-patterns-allow <rule>: <reason>` on the line above it.',
                    id: file,
                    loc: { file, line: first.line, column: 1 },
                    stack: '',
                },
            });
        },
    };
}
