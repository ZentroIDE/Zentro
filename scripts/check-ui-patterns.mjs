import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeUiPatterns, MIGRATION_DEADLINES } from './check-ui-patterns-lib.mjs';
import { resolveScopedFiles } from './changed-files-lib.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const SOURCE_ROOT = path.resolve(REPO_ROOT, 'frontend', 'src');
const requestedFiles = process.argv.slice(2);
const scopedFiles = resolveScopedFiles(REPO_ROOT, requestedFiles);

const { critical, migration, formatViolation } = analyzeUiPatterns({
  repoRoot: REPO_ROOT,
  sourceRoot: SOURCE_ROOT,
  files: scopedFiles,
  scoped: requestedFiles.length > 0,
});

if (migration.length > 0) {
  console.warn('UI pattern migration warnings:');
  for (const violation of migration) {
    console.warn(formatViolation(violation));
  }
  const listedRules = new Set(migration.map(v => v.rule));
  for (const [rule, deadline] of Object.entries(MIGRATION_DEADLINES)) {
    if (listedRules.has(rule)) {
      console.warn(`- [migration-deadline] ${rule} promotes to critical on ${deadline}`);
    }
  }
}

if (critical.length > 0) {
  console.error('UI pattern rules failed:');
  for (const violation of critical) {
    console.error(formatViolation(violation));
  }
  console.error(
    '\nSee docs/rules/ui-patterns.md. Suppress a specific line with a comment on the line ' +
      'above it: // ui-patterns-allow <rule>: <reason>',
  );
  process.exit(1);
}

console.log('UI pattern rules passed.');
