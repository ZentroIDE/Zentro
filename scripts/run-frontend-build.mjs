// SPDX-License-Identifier: GPL-3.0-only
//
// Dispatches `npm run build` (frontend) to the full ship-grade chain
// (format + guardrails + boundaries + design-system contract + tsc + vite
// build) or the fast dev chain (tsc + vite build only), based on
// ZENTRO_FAST_BUILD. build_zentro.ps1 sets that env var for -Dev builds;
// everything else (verify:push, CI, `npm run build` release) is unaffected.
import { spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'frontend');
const target = process.env.ZENTRO_FAST_BUILD === '1' ? 'build:fast' : 'build:full';

const result = spawnSync('npm', ['run', target], {
    cwd: frontendDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
});

if (result.error) {
    console.error(result.error);
    process.exit(1);
}

process.exit(result.status ?? 1);
