import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isTestFile, walkGuardrailSourceFiles } from './check-fe-guardrails-lib.mjs';

// TypeScript is a frontend devDependency, not a root one — this script lives
// at the repo root (a sibling of frontend/, not an ancestor), so Node's
// module resolution won't find it from a bare `import 'typescript'`. Load it
// from frontend/node_modules explicitly instead of adding a root dependency
// only this one script needs.
const require = createRequire(import.meta.url);
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
export const ts = require(path.join(REPO_ROOT, 'frontend', 'node_modules', 'typescript'));

// docs/rules/ui-patterns.md is the human-readable version of every rule
// below — keep them in sync when either changes.
export const MIGRATION_DEADLINES = {
  'ui-button-no-geometry-classname': '2027-01-31',
  'ui-cancel-is-ghost': '2026-12-31',
  'ui-icon-button-needs-label': '2026-12-31',
  'ui-no-pill-outside-chip': '2027-01-31',
  'ui-no-adhoc-spinner': '2027-01-31',
  'ui-no-raw-error-toast': '2026-12-31',
};

const CANCEL_LABEL_RE = /^(cancel|back|close)$/i;
const GEOMETRY_CLASS_RE = /^(h-\d|w-\d|size-\d|p[xytblr]?-\d|rounded(-\w+)?$|text-\[)/;
const PILL_EXEMPT_RE = /^(h|w)-(1|1\.5|2)$/; // small status dots, not pill shapes
const RAW_ERROR_TEMPLATE_RE = /\$\{(?:String\()?(?:err|error)\b/i;
const ALLOW_COMMENT_RE = /^\s*\/\/\s*ui-patterns-allow\s+([a-z0-9-]+)\s*:\s*\S/i;

function isUiOwner(relPath) {
  return relPath.startsWith('components/ui/');
}

function lineOf(sourceFile, pos) {
  return sourceFile.getLineAndCharacterOfPosition(pos).line + 1;
}

function lineText(content, lineNumber) {
  return content.split('\n')[lineNumber - 1] ?? '';
}

/** The line directly above carries `// ui-patterns-allow <rule>: <reason>`. */
function isAllowed(content, lineNumber, rule) {
  const above = lineText(content, lineNumber - 1);
  const match = above.match(ALLOW_COMMENT_RE);
  return Boolean(match && match[1].toLowerCase() === rule.toLowerCase());
}

function getJsxAttributes(openingElement, ts) {
  const attrs = new Map();
  let hasSpread = false;
  for (const prop of openingElement.attributes.properties) {
    if (ts.isJsxSpreadAttribute(prop)) {
      hasSpread = true;
      continue;
    }
    if (!ts.isJsxAttribute(prop)) continue;
    const name = prop.name.getText();
    const init = prop.initializer;
    if (!init) {
      attrs.set(name, { present: true, literal: undefined });
      continue;
    }
    if (ts.isStringLiteral(init)) {
      attrs.set(name, { present: true, literal: init.text });
      continue;
    }
    if (ts.isJsxExpression(init) && init.expression && ts.isStringLiteral(init.expression)) {
      attrs.set(name, { present: true, literal: init.expression.text });
      continue;
    }
    // Dynamic value (variable, ternary, template literal, ...): we know the
    // attribute is present, but not its value — rules that need the literal
    // skip it rather than guess.
    attrs.set(name, { present: true, literal: null });
  }
  return { attrs, hasSpread };
}

/** Unwraps the common conditional-render shapes (`cond && <X/>`, `cond ? <X/> : <Y/>`,
 *  parens) down to the JSX nodes they could render — just enough to find a
 *  Button inside `{isPrimary && <Button variant='default' />}`, not a full
 *  control-flow analysis. */
function unwrapJsxCandidates(expr, ts, out) {
  if (!expr) return;
  if (ts.isParenthesizedExpression(expr)) {
    unwrapJsxCandidates(expr.expression, ts, out);
    return;
  }
  if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
    unwrapJsxCandidates(expr.right, ts, out);
    return;
  }
  if (ts.isConditionalExpression(expr)) {
    unwrapJsxCandidates(expr.whenTrue, ts, out);
    unwrapJsxCandidates(expr.whenFalse, ts, out);
    return;
  }
  if (ts.isJsxElement(expr) || ts.isJsxSelfClosingElement(expr) || ts.isJsxFragment(expr)) {
    out.push(expr);
  }
}

function directJsxChildren(containerNode, ts) {
  const children =
    ts.isJsxElement(containerNode) || ts.isJsxFragment(containerNode)
      ? containerNode.children
      : undefined;
  if (!children) return [];
  const out = [];
  for (const child of children) {
    if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) {
      out.push(child);
      continue;
    }
    if (ts.isJsxExpression(child)) {
      unwrapJsxCandidates(child.expression, ts, out);
    }
  }
  return out;
}

function buttonTag(node, ts) {
  if (ts.isJsxSelfClosingElement(node)) return node.tagName.getText();
  if (ts.isJsxElement(node)) return node.openingElement.tagName.getText();
  return null;
}

function childText(jsxElement, ts) {
  if (!ts.isJsxElement(jsxElement)) return '';
  return jsxElement.children
    .map(child => (ts.isJsxText(child) ? child.getText() : ''))
    .join('')
    .trim();
}

function collectAllJsxContainers(sourceFile, ts) {
  const containers = [];
  const visit = node => {
    if (ts.isJsxElement(node) || ts.isJsxFragment(node)) containers.push(node);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return containers;
}

function snippet(sourceFile, node) {
  const text = node.getText(sourceFile).split('\n')[0].trim();
  return text.length > 100 ? `${text.slice(0, 100)}...` : text;
}

function pushViolation(list, { severity, rule, file, line, snip }) {
  list.push({ severity, rule, file, line, snippet: snip });
}

function analyzeButtons(file, relPath, content, sourceFile, ts, critical, migration) {
  const buttonNodes = [];
  const visit = node => {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText() === 'Button') {
      buttonNodes.push(node);
    } else if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'Button') {
      buttonNodes.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  for (const node of buttonNodes) {
    const opening = ts.isJsxElement(node) ? node.openingElement : node;
    const { attrs, hasSpread } = getJsxAttributes(opening, ts);
    const line = lineOf(sourceFile, node.getStart());
    const snip = snippet(sourceFile, node);

    // ui-button-explicit-variant / ui-button-no-legacy-size: a spread
    // (`{...props}`) could be carrying `variant`/`size` from the caller, so
    // skip rather than false-positive.
    if (!hasSpread) {
      if (!attrs.has('variant') && !isAllowed(content, line, 'ui-button-explicit-variant')) {
        pushViolation(critical, {
          severity: 'critical',
          rule: 'ui-button-explicit-variant',
          file,
          line,
          snip,
        });
      }
      const sizeAttr = attrs.get('size');
      if (
        sizeAttr?.literal &&
        ['sm', 'md', 'lg', 'icon-xs', 'icon-sm', 'icon-md'].includes(sizeAttr.literal) &&
        !isAllowed(content, line, 'ui-button-no-legacy-size')
      ) {
        pushViolation(critical, {
          severity: 'critical',
          rule: 'ui-button-no-legacy-size',
          file,
          line,
          snip,
        });
      }
    }

    // ui-button-no-geometry-classname
    const classNameAttr = attrs.get('className');
    if (classNameAttr?.literal && !isAllowed(content, line, 'ui-button-no-geometry-classname')) {
      const tokens = classNameAttr.literal.split(/\s+/).filter(Boolean);
      if (tokens.some(token => GEOMETRY_CLASS_RE.test(token.replace(/!$/, '')))) {
        pushViolation(migration, {
          severity: 'migration',
          rule: 'ui-button-no-geometry-classname',
          file,
          line,
          snip,
        });
      }
    }

    // ui-icon-button-needs-label
    const size = attrs.get('size')?.literal;
    if (
      (size === 'icon' || size === 'micro') &&
      !attrs.has('aria-label') &&
      !attrs.has('title') &&
      !isAllowed(content, line, 'ui-icon-button-needs-label')
    ) {
      pushViolation(migration, {
        severity: 'migration',
        rule: 'ui-icon-button-needs-label',
        file,
        line,
        snip,
      });
    }

    // ui-cancel-is-ghost
    const text = childText(node, ts);
    const variant = attrs.get('variant')?.literal;
    if (
      CANCEL_LABEL_RE.test(text) &&
      variant !== undefined &&
      variant !== null &&
      variant !== 'ghost' &&
      !isAllowed(content, line, 'ui-cancel-is-ghost')
    ) {
      pushViolation(migration, {
        severity: 'migration',
        rule: 'ui-cancel-is-ghost',
        file,
        line,
        snip,
      });
    }
  }

  // ui-single-primary-per-group: more than one variant='default' Button as
  // a direct (or `cond && <Button/>`-wrapped) child of the same container.
  for (const container of collectAllJsxContainers(sourceFile, ts)) {
    const primaryButtons = directJsxChildren(container, ts).filter(child => {
      if (buttonTag(child, ts) !== 'Button') return false;
      const opening = ts.isJsxElement(child) ? child.openingElement : child;
      const { attrs } = getJsxAttributes(opening, ts);
      return attrs.get('variant')?.literal === 'default';
    });
    if (primaryButtons.length > 1) {
      for (const btn of primaryButtons) {
        const line = lineOf(sourceFile, btn.getStart());
        if (isAllowed(content, line, 'ui-single-primary-per-group')) continue;
        pushViolation(critical, {
          severity: 'critical',
          rule: 'ui-single-primary-per-group',
          file,
          line,
          snip: snippet(sourceFile, btn),
        });
      }
    }
  }
}

function analyzeLineRules(file, relPath, content, critical, migration) {
  const lines = content.split('\n');
  lines.forEach((rawLine, index) => {
    const lineNumber = index + 1;
    const line = rawLine;

    if (!isUiOwner(relPath) && /rounded-full/.test(line)) {
      const isDot = PILL_EXEMPT_RE.test(line.match(/[hw]-[\d.]+/)?.[0] ?? '');
      if (!isDot && !isAllowed(content, lineNumber, 'ui-no-pill-outside-chip')) {
        migration.push({
          severity: 'migration',
          rule: 'ui-no-pill-outside-chip',
          file,
          line: lineNumber,
          snippet: line.trim(),
        });
      }
    }

    // Critical, not migration: PR 4 migrated every hand-rolled tab strip
    // onto the TabStrip/Tabs primitives (0 violations at the time), so this
    // one never had a warming-up period the way the other line rules do.
    if (!isUiOwner(relPath) && /role\s*=\s*['"]tab['"]/.test(line)) {
      if (!isAllowed(content, lineNumber, 'ui-no-handrolled-tabs')) {
        critical.push({
          severity: 'critical',
          rule: 'ui-no-handrolled-tabs',
          file,
          line: lineNumber,
          snippet: line.trim(),
        });
      }
    }

    if (!isUiOwner(relPath) && /animate-spin/.test(line) && /Loader2/.test(content)) {
      if (!isAllowed(content, lineNumber, 'ui-no-adhoc-spinner')) {
        migration.push({
          severity: 'migration',
          rule: 'ui-no-adhoc-spinner',
          file,
          line: lineNumber,
          snippet: line.trim(),
        });
      }
    }

    if (/toast\.(error|success|info|warning)\s*\(/.test(line) && RAW_ERROR_TEMPLATE_RE.test(line)) {
      if (!isAllowed(content, lineNumber, 'ui-no-raw-error-toast')) {
        migration.push({
          severity: 'migration',
          rule: 'ui-no-raw-error-toast',
          file,
          line: lineNumber,
          snippet: line.trim(),
        });
      }
    }
  });
}

/**
 * Analyzes `.tsx`/`.ts` files for the UI pattern rules in
 * docs/rules/ui-patterns.md. Button-shape rules are AST-based (TypeScript
 * compiler API) because a `<Button ...>` call commonly spans several lines —
 * the line-regex guardrails in check-fe-guardrails-lib.mjs can't see a
 * multi-line JSX attribute. The remaining rules (pill shape, hand-rolled
 * tabs, ad-hoc spinners, raw-error toasts) are single-line patterns and stay
 * regex-based, consistent with that file's style.
 */
export function analyzeUiPatterns({ repoRoot, sourceRoot, files = [], scoped = false }) {
  const normalize = list =>
    [...new Set(list)]
      .filter(file => file.startsWith(sourceRoot + path.sep) || file === sourceRoot)
      .filter(file => /\.tsx?$/.test(file));
  const scopedFiles = normalize(files);
  const targetFiles = scoped ? scopedFiles : scopedFiles.length > 0 ? scopedFiles : walkGuardrailSourceFiles(sourceRoot);

  const critical = [];
  const migration = [];

  for (const file of targetFiles) {
    if (isTestFile(file)) continue;
    const relPath = path.relative(sourceRoot, file).replace(/\\/g, '/');
    const content = readFileSync(file, 'utf8');

    if (/\.tsx$/.test(file)) {
      const sourceFile = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      analyzeButtons(file, relPath, content, sourceFile, ts, critical, migration);
    }
    analyzeLineRules(file, relPath, content, critical, migration);
  }

  const formatViolation = violation => {
    const displayPath = path.relative(repoRoot, violation.file).replace(/\\/g, '/');
    return `- [${violation.rule}] ${displayPath}:${violation.line} -> ${violation.snippet}`;
  };

  const today = new Date().toISOString().slice(0, 10);
  const stillMigration = [];
  for (const violation of migration) {
    const deadline = MIGRATION_DEADLINES[violation.rule];
    if (deadline && today >= deadline) {
      critical.push({ ...violation, severity: 'critical', rule: `${violation.rule}::migration-deadline` });
      continue;
    }
    stillMigration.push(violation);
  }

  return { critical, migration: stillMigration, formatViolation };
}
