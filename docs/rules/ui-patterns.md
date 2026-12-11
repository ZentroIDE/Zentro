# UI Pattern Rules

Decision rules for the shapes already in `components/ui` — which `Button` variant, when to
reach for a pill vs. an outline vs. a tab, and the one feedback/confirmation pattern each kind
of moment uses. Written so a new UI surface (by a person or an agent) matches the rest of the
app on sight, without re-deriving the decision each time.

Enforced automatically by `scripts/check-ui-patterns.mjs` (see [Enforcement](#enforcement)) —
critical rules fail the build, migration rules warn until their deadline.

## Buttons — pick by role, never by look

| Role | Variant | Notes |
|---|---|---|
| Primary (the one action the surface exists for: Save, Run, Connect, Import) | `default` | **max 1** per dialog footer / `ActionBar` / toolbar group |
| Dangerous primary (Drop, Delete, Force) | `destructive` | replaces `default`, never sits next to another primary. Reserved for extremely dangerous, hard-to-undo actions |
| Negative action (Stop, Discard, Remove, Clear) | `ghost` + `tone='destructive'` | the filled `destructive` variant is too loud for these; icon-only uses `size='icon'` + `aria-label` |
| Secondary next to a primary (Cancel, Back, Close) | `ghost` | Cancel is always ghost, always to the left of the primary |
| Standalone secondary that must stay visible without a primary nearby (Test Connection, Browse…, Add filter) | `outline` | |
| Navigation / toolbar / icon actions / list-row actions | `ghost` + `size='icon'` or `'micro'` | icon-only requires `aria-label` or `title` |
| Inline text action inside prose | `link` | |
| `secondary` (filled, neutral surface) | reserved for segmented/toggle-like controls only — not a general-purpose default | |

- `variant` is **required** on every `<Button>` — never rely on the component default. This is
  enforced, not a style preference: the default is `variant='secondary'`, the opposite of the
  usual shadcn convention where a bare button reads as primary. A bare `<Button>` in this
  codebase is not your primary action.
- Loading state is `state='loading'`, never a hand-rolled `Loader2` + `animate-spin` inside a
  Button.
- Size only via `size` (`default | icon | micro`). The legacy `sm|md|lg|icon-xs|icon-sm|icon-md`
  values still normalize at runtime but are rejected by the checker — write what they resolve to.
- Never override geometry (`h-*`, `w-*`, `p*-*`, `rounded-*`, an arbitrary `text-[…]` size) via
  `className` on a Button. If the built-in sizes don't fit, that's a primitive gap — raise it,
  don't patch around it locally.

## Shapes: pill, outline, square

- **Pill (`rounded-full`)** is for state/filter tokens only: filter chips, toggle chips, count
  pills, a segmented control's thumb. It is never an action-button shape. Status dots
  (`size-1.5`/`size-2`, etc.) are the one exception — they're not pills, they're indicators.
  Everything else that wants a pill shape goes through a `Chip` primitive, not a raw
  `rounded-full` className in feature code.
- **Outline** marks something actionable that isn't the main action of the surface (see the
  Button table), or an input-like container.
- **Badge** (`rounded-md`, uppercase label) is read-only metadata — an environment, an object
  kind, a count. It is not clickable; if it needs to be, it's not a Badge.

## Tabs — three kinds, three primitives

| Kind | Use | Primitive |
|---|---|---|
| Document tabs | things the user opens, closes, and reorders — the editor, result panel, terminal, log | the shared `TAB_STRIP_*` tab-strip recipe in `components/ui/contract.ts` |
| View tabs | switching views inside one panel (TableInfo: Columns / Keys / DDL) | `Tabs` (underline style) |
| Segmented control | 2–4 mutually exclusive modes, small (Grid/JSON, Light/Dark) | a segmented control, not a tab strip and not a radio group styled to look like one |

A hand-rolled `role='tab'` in feature code (outside `components/ui`) is not allowed — if a
surface needs tab semantics, it composes one of the three primitives above.

## Feedback

- A panel that failed to load shows an inline error with a Retry action, not just a toast. Toast
  is for background/async outcomes the user isn't staring at a loading state for.
- Never put a raw `${error}` / `${String(err)}` into a toast message — route it through
  `lib/errors.ts`'s `getErrorMessage` (or the equivalent) so the user sees something they can act
  on, not a stack-trace fragment.
- Loading is `DataLoading`/`Spinner`/Button's `state='loading'` — never an ad-hoc `Loader2` +
  `animate-spin` pair in feature code.
- Empty is `DataEmpty`/`EmptyPanelState` — a panel never silently `return null`s its content.

## Confirmations

One primitive per shape: `ConfirmDialog` for a blocking confirmation, `InlineConfirm` for an
in-row one, `WriteConfirmDialog` for anything that previews executable SQL. Don't hand-roll a new
confirm dialog when one of these already fits.

## Enforcement

- `scripts/check-ui-patterns.mjs` (built on the TypeScript compiler API, not line regexes — a
  `<Button>` call routinely spans several lines, which a regex can't see reliably) checks the
  Button-shape rules above, plus the pill/tabs/spinner/toast line rules. It's wired into
  `frontend`'s `check:guardrails` script, so it runs on every `npm run build` and every
  `verify:push`.
- Run it directly: `node scripts/check-ui-patterns.mjs` (whole repo) or
  `node scripts/check-ui-patterns.mjs <file> <file> ...` (scoped, what the pre-commit hook uses).
- A **critical** finding fails the build. A **migration** finding warns until its listed deadline
  in `scripts/check-ui-patterns-lib.mjs`, then promotes to critical.
- A specific line can be exempted with a comment directly above it, reason required:
  `// ui-patterns-allow <rule-id>: <reason>`. Use it sparingly — it's meant for a genuine
  exception, not a way to silence a rule you don't want to deal with yet.
