#!/usr/bin/env node
// Codemod for ui-button-explicit-variant / ui-button-no-legacy-size (see
// docs/rules/ui-patterns.md). Makes two changes to every `<Button ...>` JSX
// element, text-splicing the original file rather than reprinting it from
// the AST so formatting elsewhere in the file is untouched:
//   1. A Button with no `variant` attribute (and no spread, which could be
//      carrying one) gets `variant='secondary'` — the component's current
//      default, so this is a no-op visually. (Buttons that should actually
//      be `variant='default'` are a design call, not a mechanical rewrite —
//      left for a follow-up that looks at each one.)
//   2. A legacy `size='sm'|'md'|'lg'|'icon-xs'|'icon-sm'|'icon-md'` is
//      rewritten to what Button.tsx's normalizeButtonSize() already maps it
//      to at runtime, so behavior is unchanged, just made explicit.
//
// Usage: node scripts/codemods/button-variants.mjs [--check]
//   --check: report files that would change, without writing them (exit 1
//   if any would).

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ts } from '../check-ui-patterns-lib.mjs';
import { walkGuardrailSourceFiles, isTestFile } from '../check-fe-guardrails-lib.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..');
const SOURCE_ROOT = path.resolve(REPO_ROOT, 'frontend', 'src');

const LEGACY_SIZE_MAP = {
  sm: 'default',
  md: 'default',
  lg: 'default',
  'icon-xs': 'micro',
  'icon-sm': 'icon',
  'icon-md': 'icon',
};

function quoteCharOf(stringLiteralNode) {
  return stringLiteralNode.getText()[0];
}

/** Collects {start, end, replacement} edits for one file's Button elements,
 *  applied to the raw text in reverse order so earlier offsets stay valid. */
function collectEdits(sourceFile) {
  const edits = [];

  const visit = node => {
    const isButton =
      (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) &&
      node.tagName.getText() === 'Button';

    if (isButton) {
      let hasVariant = false;
      let hasSpread = false;

      for (const prop of node.attributes.properties) {
        if (ts.isJsxSpreadAttribute(prop)) {
          hasSpread = true;
          continue;
        }
        if (!ts.isJsxAttribute(prop)) continue;
        if (prop.name.getText() === 'variant') hasVariant = true;
        if (prop.name.getText() === 'size' && prop.initializer) {
          const init = prop.initializer;
          const literal = ts.isStringLiteral(init)
            ? init
            : ts.isJsxExpression(init) && init.expression && ts.isStringLiteral(init.expression)
              ? init.expression
              : null;
          if (literal && LEGACY_SIZE_MAP[literal.text]) {
            const quote = quoteCharOf(literal);
            edits.push({
              start: literal.getStart(sourceFile),
              end: literal.getEnd(),
              replacement: `${quote}${LEGACY_SIZE_MAP[literal.text]}${quote}`,
            });
          }
        }
      }

      if (!hasVariant && !hasSpread) {
        const insertAt = node.tagName.getEnd();
        edits.push({ start: insertAt, end: insertAt, replacement: ` variant='secondary'` });
      }
    }

    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return edits;
}

function applyEdits(content, edits) {
  const sorted = [...edits].sort((a, b) => b.start - a.start);
  let out = content;
  for (const edit of sorted) {
    out = out.slice(0, edit.start) + edit.replacement + out.slice(edit.end);
  }
  return out;
}

function run() {
  const checkOnly = process.argv.includes('--check');
  const files = walkGuardrailSourceFiles(SOURCE_ROOT).filter(
    file => file.endsWith('.tsx') && !isTestFile(file),
  );

  let changedCount = 0;
  for (const file of files) {
    const content = readFileSync(file, 'utf8');
    const sourceFile = ts.createSourceFile(
      file,
      content,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const edits = collectEdits(sourceFile);
    if (edits.length === 0) continue;

    changedCount += 1;
    const relPath = path.relative(REPO_ROOT, file).replace(/\\/g, '/');
    console.log(`${checkOnly ? 'would change' : 'changed'}: ${relPath} (${edits.length} edit(s))`);

    if (!checkOnly) {
      writeFileSync(file, applyEdits(content, edits));
    }
  }

  if (changedCount === 0) {
    console.log('No Button elements need a codemod.');
    return;
  }

  if (checkOnly) {
    console.log(`\n${changedCount} file(s) would change. Run without --check to apply.`);
    process.exit(1);
  }

  console.log(`\nUpdated ${changedCount} file(s). Run the frontend formatter next.`);
}

run();
