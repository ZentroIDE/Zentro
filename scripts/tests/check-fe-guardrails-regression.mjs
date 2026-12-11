import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { analyzeFeGuardrails } from '../check-fe-guardrails-lib.mjs';

function setupRepo(files) {
  const repoRoot = mkdtempSync(path.join(os.tmpdir(), 'zentro-guardrails-'));
  const srcRoot = path.join(repoRoot, 'frontend', 'src');
  mkdirSync(srcRoot, { recursive: true });
  for (const [relPath, content] of Object.entries(files)) {
    const target = path.join(srcRoot, relPath);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return { repoRoot, srcRoot };
}

// A rule whose MIGRATION_DEADLINES date has passed is reported as critical, with its
// name suffixed "::migration-deadline". Look in both lists and match the name prefix.
function run() {
  {
    const { repoRoot, srcRoot } = setupRepo({
      'components/layout/Foo.tsx': `
        export function Foo() {
          return <div style={{ gap: '10px', fontSize: '15px' }}>X</div>;
        }
      `,
    });
    const result = analyzeFeGuardrails({ repoRoot, sourceRoot: srcRoot });
    assert.ok([...result.migration, ...result.critical].some((v) => v.rule.startsWith('no-inline-px-spacing-or-typography')));
  }

  {
    const { repoRoot, srcRoot } = setupRepo({
      'components/ui/Input.tsx': `
        export function Input() {
          return <input className="focus-visible:ring-2" />;
        }
      `,
    });
    const result = analyzeFeGuardrails({ repoRoot, sourceRoot: srcRoot });
    assert.equal(
      [...result.migration, ...result.critical].some((v) => v.rule.startsWith('no-native-controls-outside-allowlist')),
      false,
    );
  }

  {
    const { repoRoot, srcRoot } = setupRepo({
      'components/feature/Bar.tsx': `
        export function Bar() {
          return <button className="hover:bg-muted">Open</button>;
        }
      `,
      'styles/bar.css': `
        .bar {
          padding: 10px;
        }
      `,
    });
    const result = analyzeFeGuardrails({ repoRoot, sourceRoot: srcRoot });
    assert.ok([...result.migration, ...result.critical].some((v) => v.rule.startsWith('interactive-requires-focus-visible')));
    assert.ok([...result.migration, ...result.critical].some((v) => v.rule.startsWith('compact-spacing-scale-only')));
    assert.ok(
      [...result.migration, ...result.critical].some((v) => v.rule.startsWith('no-feature-local-interactive-state-styling')),
    );
  }

  {
    const { repoRoot, srcRoot } = setupRepo({
      'components/layout/Toolbar.tsx': `
        export function Toolbar() {
          return <button className="hover:bg-muted">Open</button>;
        }
      `,
    });
    const result = analyzeFeGuardrails({ repoRoot, sourceRoot: srcRoot });
    assert.ok([...result.migration, ...result.critical].some((v) => v.rule.startsWith('interactive-requires-focus-visible::migration-deadline')));
  }

  {
    const { repoRoot, srcRoot } = setupRepo({
      'components/sidebar/RowDetailTab.tsx': `
        export function RowDetailTab() {
          return <div className="bg-(--state-selected-bg)">Selected</div>;
        }
      `,
    });
    const result = analyzeFeGuardrails({ repoRoot, sourceRoot: srcRoot });
    assert.ok(
      [...result.migration, ...result.critical].some(
        (v) => v.rule.startsWith('no-feature-local-interactive-state-styling::migration-deadline'),
      ),
    );
  }

  {
    const { repoRoot, srcRoot } = setupRepo({
      'components/sidebar/RowDetailTab.tsx': `
        import { interactiveSelected } from '../ui/contract';
        export function RowDetailTab() {
          return <div className={interactiveSelected}>Selected</div>;
        }
      `,
      'components/ui/button.tsx': `
        export function Button() {
          return <button className="hover:bg-muted">Allowed in ui layer</button>;
        }
      `,
    });
    const result = analyzeFeGuardrails({ repoRoot, sourceRoot: srcRoot });
    assert.equal(
      [...result.migration, ...result.critical].some((v) => v.rule.includes('no-feature-local-interactive-state-styling')),
      false,
    );
    assert.equal(
      [...result.migration, ...result.critical].some((v) => v.rule.startsWith('no-feature-local-interactive-state-styling')),
      false,
    );
  }

  {
    const { repoRoot, srcRoot } = setupRepo({
      'components/layout/Button.tsx': `
        export function Button() {
          return <div>bad fork</div>;
        }
      `,
    });
    const result = analyzeFeGuardrails({ repoRoot, sourceRoot: srcRoot });
    assert.ok([...result.migration, ...result.critical].some((v) => v.rule.startsWith('no-shared-primitive-forks')));
  }

  {
    const { repoRoot, srcRoot } = setupRepo({
      'components/layout/Dim.tsx': `
        export function Dim() {
          return <span className="text-muted-foreground/50">dim</span>;
        }
      `,
      'components/layout/Fine.tsx': `
        export function Fine() {
          return <span className="text-foreground/80 text-muted-foreground">fine</span>;
        }
      `,
    });
    const result = analyzeFeGuardrails({ repoRoot, sourceRoot: srcRoot });
    const hits = result.critical.filter((v) => v.rule === 'no-alpha-dimmed-text');
    assert.equal(hits.length, 1);
    assert.ok(hits[0].file.endsWith('Dim.tsx'));
  }

  {
    const { repoRoot, srcRoot } = setupRepo({
      'components/layout/Row.tsx': `
        export function Row() {
          return <div role="button" tabIndex={0}>row</div>;
        }
      `,
      'components/layout/Selector.tsx': `
        export const css = '[role="button"]';
      `,
    });
    const result = analyzeFeGuardrails({ repoRoot, sourceRoot: srcRoot });
    const hits = result.migration.filter((v) => v.rule === 'no-role-button-outside-ui');
    assert.equal(hits.length, 1);
    assert.ok(hits[0].file.endsWith('Row.tsx'));
  }

  console.log('Guardrail regression tests passed.');
}

try {
  run();
} catch (error) {
  console.error('Guardrail regression tests failed.');
  console.error(error);
  process.exit(1);
}
