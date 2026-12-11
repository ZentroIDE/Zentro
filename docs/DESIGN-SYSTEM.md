# Zentro design system

What to use, and for what. Read this before you build or change any UI. It sits on top of the
code, which stays the source of truth: [`components/ui/`](../frontend/src/components/ui),
[`styles/tokens.css`](../frontend/src/styles/tokens.css) and
[`components/ui/contract.ts`](../frontend/src/components/ui/contract.ts). The detailed rule sets
are [ui-patterns](rules/ui-patterns.md) and [settings-ui](rules/settings-ui.md); this page tells
you which one applies and why.

## Philosophy

Zentro is a SQL IDE where **safety is the spine** and the interface stays **calm**. Every choice
below follows from those two ideas ([CONTEXT.md](../CONTEXT.md), [ENGINEERING.md](ENGINEERING.md)).

1. **One thing matters on each surface.** Each screen, dialog and row has at most one primary
   action. If everything is emphasised, nothing is.
2. **Calm over clever.** No decoration, no animation that does not explain a change, no new
   colour for a one-off. Reuse what exists.
3. **Dangerous looks dangerous, and only that.** Red (`destructive`) is reserved for actions that
   delete or break something. Environment colours (dev, staging, production) tell people where
   they are; they are not decoration.
4. **Read, then act.** Text comes first, the control sits under it. People should not scan
   sideways for the button that belongs to a paragraph.
5. **Keyboard and assistive tech are first-class.** Anything you can click you can reach with the
   keyboard, with a visible focus ring and a name.
6. **Primitives first.** Controls come from `components/ui`. A native `<button>`, `<input>` or
   `<textarea>` in feature code fails `npm run check:frontend:guardrails`.

## Principles to check your work against

| Principle | Check |
| --- | --- |
| **Accessibility** | Tab through it. Is the focus ring visible? Does every icon-only control have `aria-label` or `title`? Is state (selected, pressed, busy, disabled) exposed with `aria-*`? Is text readable in light and dark themes using tokens rather than fixed colours? |
| **Aesthetics** | Spacing comes from the scale, type from the five roles, radius from the tokens. No arbitrary `px` for spacing and no `text-[11px]`. Alignment is on a shared edge. |
| **Structure** | One header, then rows or groups. Groups are named with a title and separated by space, not by borders or cards inside a section. |
| **Organisation** | The most important thing is first and the most visible. Rarely-used detail is folded away. Related controls sit together, unrelated ones do not. |

## Tokens: what to use where

Always use a token, never a hex value. Tokens are defined in `styles/tokens.css`, exposed to
Tailwind in `index.css`, and follow the Seed, Map, Alias model in
[ADR 0011](adr/0011-theme-token-architecture.md). Prefer the canonical name (`destructive`) over
an alias.

| Purpose | Use | Do not |
| --- | --- | --- |
| Page and panel background | `--background`, `--surface-app`, `--surface-panel`, `--card` | Stack extra backgrounds to fake depth |
| Popups, menus, dialogs | `--popover`, `--surface-elevated` | Reuse `--card` for floating things |
| Body text | `--foreground`, `--content-primary` | Pure black or white |
| Secondary text, helper text, labels | `text-muted-foreground` (`--content-secondary`), then `text-text-muted` (`--content-muted`) for the quietest tier | An alpha modifier or opacity on any text colour (`text-muted-foreground/50`); `npm run check:frontend:guardrails` rejects it |
| Borders and dividers | `--border`, `--border-subtle`, `--border-panel`; `--border-grid` for the result grid | A new grey per component |
| Boundary of an input, select, checkbox or radio | `--input` (`--border-control`), which reaches 3:1 | A hairline token on a text-entry control |
| Inputs | `--input` border, `--ring` for focus | A custom focus style |
| Main brand action and selection | `--primary` | Using primary for decoration |
| Delete, drop, irreversible | `--destructive` and `--status-destructive` | Red for "important" |
| Status or accent colour as text | `text-destructive`, `text-warning`, `text-success`, `text-info`, `text-primary`; in CSS `--status-*-text` and `--interactive-text` | A fill token (`--status-destructive`, `--interactive-primary`) as a text colour |
| Environment name on its own tint | `--env-text-dev`, `--env-text-sta`, `--env-text-pro` | `--env-color-*` as text |
| Warning, success, info | `--status-warning`, `--status-success`, `--status-info` and their `--state-*` backgrounds | Green or amber picked by eye |
| Hover, selected, active, disabled | `--state-hover-bg`, `--state-selected-bg`, `--state-active-*`, `--state-disabled-opacity` | Hand-written hover colours |
| Result grid text | `--font-family-grid` (JetBrains Mono, tabular numerals) | Per-cell fonts |
| Editor and code text | `--font-family-mono` | Hard-coded font stacks |
| Spacing | `--space-1` to `--space-10` (4px steps), `--layout-panel-gap`, `--layout-panel-padding` | Raw `px` values in padding or gap |
| Radius | `--radius` and `--radius-scale-*` | Per-component corner values |
| Control size | `--control-height-default`, `-icon`, `-micro` through `Button` and `Input` `size` | Overriding height or width in `className` |
| Elevation and motion | `--elevation-*`, `--motion-fast|base|slow`, `--ease-standard` | Long or bouncy animation |
| Stacking | `--layer-*` | Arbitrary `z-index` numbers |

### Type scale

Five roles, all relative to the user's base font size. Use the Tailwind utility, never a pixel
size.

| Utility | Role |
| --- | --- |
| `text-title` | Dialog and sheet headings |
| `text-section` | Panel and section headings |
| `text-body` | Default reading text |
| `text-small` | Row titles, dense controls |
| `text-label` | Helper text, captions, badges |
| `text-code` | Inline code |

## Choosing a button

Pick by role, never by look. The full table is in [ui-patterns](rules/ui-patterns.md); the short
version:

| You are building | Use |
| --- | --- |
| The one action this surface exists for (Save, Run, Connect, Upgrade) | `variant='default'`, one per footer, toolbar group or row |
| Delete, drop, force | `variant='destructive'` in a dialog; `variant='ghost'` with `tone='destructive'` in a settings row |
| A negative action (Stop, Discard, Remove, Clear) | `variant='ghost'` with `tone='destructive'`, icon-only (`size='icon'`) when a symbol says it |
| Cancel, Back, Close next to a primary | `variant='ghost'`, to the left of the primary |
| A visible secondary action with no primary nearby (Refresh, Test connection, View) | `variant='outline'` |
| Toolbar, list-row and icon actions | `variant='ghost'` with `size='icon'` or `'micro'`, plus `aria-label` |
| A link inside prose | `variant='link'` |

Rules that catch people out:

- `variant='destructive'` (the filled red button) is only for actions that are extremely dangerous
  and hard to undo: dropping data, force operations. Every other negative action is
  `ghost` + `tone='destructive'`.
- `variant` is required. A bare `<Button>` is `secondary`, not primary.
- Loading is `state='loading'`, not a spinner you add yourself.
- Never set `h-*`, `w-*`, padding or radius on a `Button`. If no size fits, the primitive has a gap, so raise it.
- Pills (`rounded-full`) are for filter and state chips only, through `Chip`. They are never action buttons.

## Layout patterns

| Pattern | Use | Where |
| --- | --- | --- |
| **Settings row** | A setting: title, description, then the control or buttons under the text. A boolean is a `SettingToggle` with the switch on the right. | [settings-ui](rules/settings-ui.md), `components/layout/settings/SettingItem.tsx` |
| **Form** | Label above, control, helper text below (`SettingField`, `FormSection`) | `components/ui/app-shell-pattern.tsx` |
| **Dialog footer** | Cancel (ghost) on the left, primary on the right, at most one primary | `Dialog`, `ConfirmDialog` |
| **Confirm** | Blocking: `ConfirmDialog`. In a row: `InlineConfirm`. Anything that previews SQL: `WriteConfirmDialog` | [ui-patterns](rules/ui-patterns.md) |
| **Empty, loading, error** | `DataEmpty`, `DataLoading`, `DataError`. A failed panel shows an inline error with Retry, not only a toast | `components/ui/app-shell-pattern.tsx` |
| **Tabs** | Documents use the tab-strip recipe, views inside a panel use `Tabs`, 2 to 4 exclusive modes use a segmented control | [ui-patterns](rules/ui-patterns.md) |
| **Sidebar panel** | Register it with `registerSidebarPanel`. Do not add a tab by hand | `components/sidebar/sidebarPanels.tsx` |
| **Conversation** | A chat thread: `MessageScroller*` scrolls and follows the newest message (and offers a scroll-to-end button), `Message` places a turn, `Bubble` wraps what the person said. The assistant's reply is not bubbled | `components/ui/message-scroller.tsx`, `message.tsx`, `bubble.tsx` |

## Accessibility baseline

- Every interactive element is reachable and operable with the keyboard. See
  [keyboard-only-checklist](keyboard-only-checklist.md) and
  [ui-interaction-contract](ui-interaction-contract.md).
- Icon-only controls have `aria-label` or `title`. Toggles expose `aria-pressed` or `aria-checked`.
- State is never colour alone. Pair colour with text, an icon or a shape.
- Do not remove the focus ring. Use the one from `contract.ts`.
- Respect the user's font size and zoom. Layout uses `rem` based tokens and flexes, so avoid fixed pixel widths for text.

## Before you open a PR

- [ ] Controls come from `components/ui`; no native form controls in feature code.
- [ ] Exactly one primary action per surface; dangerous actions use `destructive`.
- [ ] Colours, spacing, radius and type come from tokens.
- [ ] No borders or cards inside a settings section; groups use `SettingGroupTitle`.
- [ ] Icon-only controls are named; focus order makes sense.
- [ ] Checked in light and dark themes and at a narrow window width.
- [ ] `npm run check:frontend:guardrails` and `npm run check:frontend:design-system` pass.

## Changing the system itself

A new primitive, token or variant needs a reason that existing ones cannot cover. Add it in
`components/ui` or `tokens.css`, extend `designSystemContract.test.tsx` if the API changes, bump
`designSystemVersion.ts`, and update this page and the matching rule file in the same change.
