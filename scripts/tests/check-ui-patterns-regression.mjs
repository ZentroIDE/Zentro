import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { analyzeUiPatterns } from '../check-ui-patterns-lib.mjs';

function setupRepo(files) {
  const repoRoot = mkdtempSync(path.join(os.tmpdir(), 'zentro-ui-patterns-'));
  const srcRoot = path.join(repoRoot, 'frontend', 'src');
  mkdirSync(srcRoot, { recursive: true });
  for (const [relPath, content] of Object.entries(files)) {
    const target = path.join(srcRoot, relPath);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return { repoRoot, srcRoot };
}

function analyze(files) {
  const { repoRoot, srcRoot } = setupRepo(files);
  return analyzeUiPatterns({ repoRoot, sourceRoot: srcRoot });
}

function hasRule(violations, rule) {
  return violations.some(v => v.rule === rule);
}

function run() {
  // ui-button-explicit-variant: a bare <Button> is flagged...
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return <Button onClick={doThing}>Go</Button>;
        }
      `,
    });
    assert.ok(hasRule(result.critical, 'ui-button-explicit-variant'));
  }

  // ...but an explicit variant clears it, and a spread is assumed to carry one.
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return (
            <>
              <Button variant='ghost' onClick={doThing}>Go</Button>
              <Button {...rest} />
            </>
          );
        }
      `,
    });
    assert.equal(hasRule(result.critical, 'ui-button-explicit-variant'), false);
  }

  // ui-button-no-legacy-size
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return <Button variant='ghost' size='sm'>Go</Button>;
        }
      `,
    });
    assert.ok(hasRule(result.critical, 'ui-button-no-legacy-size'));
  }

  // ui-button-no-geometry-classname: migration, not critical
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return <Button variant='ghost' className='h-10 w-10 rounded-full'>Go</Button>;
        }
      `,
    });
    assert.ok(hasRule(result.migration, 'ui-button-no-geometry-classname'));
    assert.equal(hasRule(result.critical, 'ui-button-no-geometry-classname'), false);
  }

  // ui-icon-button-needs-label: size='icon' with neither aria-label nor title
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return <Button variant='ghost' size='icon'><X /></Button>;
        }
      `,
    });
    assert.ok(hasRule(result.migration, 'ui-icon-button-needs-label'));
  }
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return <Button variant='ghost' size='icon' aria-label='Close'><X /></Button>;
        }
      `,
    });
    assert.equal(hasRule(result.migration, 'ui-icon-button-needs-label'), false);
  }

  // ui-cancel-is-ghost: a Cancel/Back/Close button that isn't ghost
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return <Button variant='outline' onClick={onClose}>Cancel</Button>;
        }
      `,
    });
    assert.ok(hasRule(result.migration, 'ui-cancel-is-ghost'));
  }
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return <Button variant='ghost' onClick={onClose}>Cancel</Button>;
        }
      `,
    });
    assert.equal(hasRule(result.migration, 'ui-cancel-is-ghost'), false);
  }

  // ui-single-primary-per-group: two default-variant Buttons in one footer
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return (
            <DialogFooter>
              <Button variant='default'>Save</Button>
              <Button variant='default'>Save and close</Button>
            </DialogFooter>
          );
        }
      `,
    });
    assert.ok(hasRule(result.critical, 'ui-single-primary-per-group'));
  }
  // ...including when the second one is behind `cond && <Button/>`.
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return (
            <DialogFooter>
              <Button variant='default'>Save</Button>
              {canRestore && <Button variant='default'>Restore</Button>}
            </DialogFooter>
          );
        }
      `,
    });
    assert.ok(hasRule(result.critical, 'ui-single-primary-per-group'));
  }
  // ...but a single primary, or a primary that only exists in one branch of a
  // ternary, is fine.
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return (
            <DialogFooter>
              <Button variant='ghost'>Cancel</Button>
              <Button variant={canRestore ? 'default' : 'outline'} onClick={onRestore}>
                Restore
              </Button>
            </DialogFooter>
          );
        }
      `,
    });
    assert.equal(hasRule(result.critical, 'ui-single-primary-per-group'), false);
  }

  // ui-no-pill-outside-chip: a pill shape outside components/ui, excluding
  // small status dots.
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return <span className='rounded-full bg-muted px-2 py-1'>3</span>;
        }
      `,
    });
    assert.ok(hasRule(result.migration, 'ui-no-pill-outside-chip'));
  }
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return <span className='h-1.5 w-1.5 rounded-full bg-warning' />;
        }
      `,
    });
    assert.equal(hasRule(result.migration, 'ui-no-pill-outside-chip'), false);
  }
  {
    const result = analyze({
      'components/ui/chip.tsx': `
        export function Chip() {
          return <span className='rounded-full bg-muted px-2 py-1'>3</span>;
        }
      `,
    });
    assert.equal(hasRule(result.migration, 'ui-no-pill-outside-chip'), false);
  }

  // ui-no-handrolled-tabs: critical, not migration — every hand-rolled tab
  // strip was migrated onto TabStrip/Tabs in PR 4 (0 violations), so this
  // rule never had a warm-up period.
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return <div role='tab'>Logs</div>;
        }
      `,
    });
    assert.ok(hasRule(result.critical, 'ui-no-handrolled-tabs'));
  }

  // ui-no-adhoc-spinner: Loader2 + animate-spin together, outside components/ui
  {
    const result = analyze({
      'components/feature/Foo.tsx': `
        import { Loader2 } from 'lucide-react';
        export function Foo() {
          return <Loader2 className='animate-spin' />;
        }
      `,
    });
    assert.ok(hasRule(result.migration, 'ui-no-adhoc-spinner'));
  }

  // ui-no-raw-error-toast
  {
    const result = analyze({
      'components/feature/Foo.ts': `
        export function onFail(error) {
          toast.error(\`Could not save: \${error}\`);
        }
      `,
    });
    assert.ok(hasRule(result.migration, 'ui-no-raw-error-toast'));
  }
  {
    const result = analyze({
      'components/feature/Foo.ts': `
        export function onFail(error) {
          toast.error(\`Could not save: \${getErrorMessage(error)}\`);
        }
      `,
    });
    assert.equal(hasRule(result.migration, 'ui-no-raw-error-toast'), false);
  }

  // Suppression comment: `ui-patterns-allow <rule>: <reason>` on the line
  // above clears that one rule on that one line, and only that rule.
  {
    const withoutAllow = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          return <Button onClick={doThing}>Go</Button>;
        }
      `,
    });
    assert.ok(hasRule(withoutAllow.critical, 'ui-button-explicit-variant'));

    const withAllow = analyze({
      'components/feature/Foo.tsx': `
        export function Foo() {
          // ui-patterns-allow ui-button-explicit-variant: generated by a codegen pass
          return <Button onClick={doThing}>Go</Button>;
        }
      `,
    });
    assert.equal(hasRule(withAllow.critical, 'ui-button-explicit-variant'), false);
  }

  console.log('UI pattern regression tests passed.');
}

run();
