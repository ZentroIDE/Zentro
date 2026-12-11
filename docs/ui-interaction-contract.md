# UI Interaction Contract

This document defines the interaction-state styling contract for Zentro frontend work.

## Rules

- Treat `hover`, `selected`, `active`, `focus`, disabled, and status-tinted interactions as semantic roles owned by the design system.
- Reuse recipes from `frontend/src/components/ui/contract.ts` first.
- Reuse semantic pattern classes from `frontend/src/styles/patterns.css` when a recipe maps to a shared CSS role.
- Use `frontend/src/styles/tokens.css` only to define or extend semantic state tokens.
- Do not author feature-local interactive color mixes such as `hover:bg-*`, `hover:text-*`, `bg-primary/15`, `border-primary/35`, or direct `var(--state-*)` usage in feature TSX.

## Allowed

- Layout, spacing, sizing, and typography utilities in feature components.
- Contract recipes such as `interactiveSurface`, `interactiveSelectable`, `interactiveSelected`, `interactiveActive`, `interactiveIconAction`, `interactiveDestructive`, `interactiveSuccess`, `interactiveInfo`, `controlInfo`, and `interactiveBadge`.
- Status tones `success`, `warning`, `destructive`, and `info` via `tone`/`data-tone`. `destructive` is the canonical red tone (`error`/`danger` are not color names).
- Primitive-level exceptions inside `components/ui` when the recipe layer is the owner of that behavior.

## Not Allowed

- Feature-local selection colors.
- Feature-local hover colors for reusable interaction states.
- Ad-hoc status hover states in feature files.
- Direct semantic state token references in feature TSX when a contract recipe should own that behavior.
- Using `bg-muted` to represent a selected state — use `interactiveSelected`/`--state-selected-*` via the recipe layer.

## Workflow

1. If the interaction meaning already exists, import the recipe from `components/ui/contract.ts`.
2. If the meaning repeats but has no recipe, add a semantic pattern/tokens update in the design-system layer.
3. Only after the contract exists should feature code consume it.

## Keyboard-first

Goal: every zone of the app is usable without a mouse, Vim-style — a focus shortcut gets you
there, `h`/`j`/`k`/`l` (or arrows) move inside it, and `Esc` always gets you back to the editor.
Single-letter bindings (`h`/`l`, `x`, `r`, `1-9`, …) are gated by the `vimMode` when-key (Settings → Keyboard → Vim mode, off by default); arrows, Home/End, Enter and Esc work in every zone regardless.
TABS mode (the tab strip, `Alt+Shift+T` / `editor.focusTabStrip`, keymap in
`frontend/src/lib/shortcutRegistry.ts`) is the reference implementation:

- **Entry**: one command focuses the zone (`editor.focusTabStrip`), reachable globally and from
  the command palette.
- **Navigation**: `h`/`l` (or arrows) move focus one step; `0`/`$` (or Home/End) jump to the ends.
  Navigation also *selects* — there is no separate "confirm" step, matching how a tab strip only
  ever has one active item.
- **Manipulation**: `Shift+h`/`Shift+l` reorder in place; `g0`/`g$` move to the ends; `<`/`>` cross
  to an adjacent group. These double as global chords (e.g. `Ctrl+Shift+PageUp`) so the same
  action works whether or not the zone has focus.
- **Exit**: `i`, `Enter`, and `Esc` all return focus to the SQL editor — the default "I'm done,
  back to typing" escape hatch.
- **Discoverability**: `?` opens the command palette pre-filtered to the zone's own commands
  (`tabs.showCheatsheet` → `>tab `), and a status-bar indicator (`-- TABS --`) shows the mode is
  active.
- **A11y**: an `aria-live="polite"` region announces focus and reorder changes for screen readers.

New zones (explorer, result grid, sidebar panels, …) should follow the same recipe when they get
a keyboard mode: reuse the command registry's `when` clauses and `extraDefaultBindings` (not a
one-off keydown handler), keep every binding user-rebindable through the Shortcuts view, and keep
the exit key consistent (`Esc` → editor).

## Verification

- Run `node scripts/check-fe-guardrails.mjs`.
- Run the design-system contract test.
- For migrated surfaces, manually verify hover, selected, active, disabled, and focus-visible states in both themes.
