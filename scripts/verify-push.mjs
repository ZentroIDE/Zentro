import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const frontendDir = resolve(repoRoot, 'frontend');

function runStep(label, command, args, options = {}) {
    console.log(`\n==> ${label}`);
    const result = spawnSync(command, args, {
        cwd: repoRoot,
        stdio: 'inherit',
        shell: false,
        ...options,
    });

    if (result.error) {
        console.error(result.error);
        process.exit(1);
    }

    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
}

function runNpmStep(label, scriptName, cwd) {
    if (process.platform === 'win32') {
        runStep(label, 'cmd.exe', ['/d', '/s', '/c', `npm run ${scriptName}`], { cwd });
        return;
    }

    runStep(label, 'npm', ['run', scriptName], { cwd });
}

function ensureEmbeddedFrontendStub() {
    const distDir = resolve(frontendDir, 'dist');
    const indexFile = resolve(distDir, 'index.html');
    if (existsSync(indexFile)) return;
    mkdirSync(distDir, { recursive: true });
    writeFileSync(indexFile, '<!doctype html><html><body></body></html>\n', 'utf8');
}

// CI's secret-scan job scans the whole git history once per run
// (--log-opts="--all"); re-scanning all of history on every local push would
// only get slower over time for no benefit, since history already pushed
// was already scanned. Scope to what this push is actually introducing:
// commits not yet on origin/dev. Falls back to a full scan if origin/dev
// isn't known locally (fresh clone before the first fetch) or this push
// *is* to dev/main directly (no merge-base range to diff against).
function secretScanLogOpts() {
    const hasOriginDev =
        spawnSync('git', ['rev-parse', '--verify', 'origin/dev'], {
            cwd: repoRoot,
            stdio: 'ignore',
        }).status === 0;
    if (!hasOriginDev) return '--all';
    const mergeBase = spawnSync('git', ['merge-base', 'HEAD', 'origin/dev'], {
        cwd: repoRoot,
        encoding: 'utf8',
    });
    if (mergeBase.status !== 0) return '--all';
    const base = mergeBase.stdout.trim();
    return base ? `${base}..HEAD` : '--all';
}

ensureEmbeddedFrontendStub();

// Same detector CI's secret-scan job uses (gitleaks); scoped to this push's
// own commits instead of the whole history (see secretScanLogOpts above).
// Runs first: cheapest check, and a leaked secret should fail fast.
runStep('Secret scan', 'go', [
    'run',
    'github.com/zricethezav/gitleaks/v8@latest',
    'detect',
    '--source',
    '.',
    '--log-opts',
    secretScanLogOpts(),
    '-v',
    '--no-banner',
    '--exit-code',
    '1',
]);

runStep('Backend guardrails', 'node', ['scripts/check-be-guardrails.mjs']);
runStep('License check', 'node', ['scripts/check-licenses.mjs']);
runStep('Entitlement matrix', 'node', ['scripts/gen-entitlement-matrix.mjs', '--check']);
runStep('SPDX headers', 'node', ['scripts/add-spdx-headers.mjs', '--check']);
runStep('Export script tests', 'node', ['--test', 'scripts/tests/export-public-lib.test.mjs']);
runStep('Backend debt dashboard', 'node', ['scripts/be-debt-dashboard.mjs']);
runStep('Go vet', 'go', ['vet', './...']);
runStep('Backend tests', 'go', ['test', './...']);
runNpmStep('Frontend guardrails', 'check:guardrails', frontendDir);
runStep('Feature boundaries', 'node', ['scripts/check-feature-boundaries.mjs']);
runNpmStep('Frontend design-system contract', 'check:design-system-contract', frontendDir);
runNpmStep('Frontend debt dashboard', 'check:debt', frontendDir);
runNpmStep('Wails models presence', 'check:wails-models', frontendDir);
runNpmStep('Frontend build', 'build', frontendDir);
runNpmStep('Frontend tests', 'test', frontendDir);

// The core never references a symbol defined in a Pro file (ADR 0019). The
// only sure guardrail is building the tree someone outside the company would
// actually get: export it and build and test it on its own (also CI job
// "public-tree").
const publicTreeDir = mkdtempSync(join(tmpdir(), 'zentro-public-tree-'));
try {
    runStep('Public tree builds and tests on its own', 'node', [
        'scripts/export-public.mjs',
        '--out',
        publicTreeDir,
        '--verify',
        '--frontend',
    ]);
} finally {
    rmSync(publicTreeDir, { recursive: true, force: true });
}

console.log('\nAll pre-push checks passed.');
