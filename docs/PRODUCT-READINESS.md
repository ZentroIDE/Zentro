# Product Readiness Backlog

A static, read-only audit of the frontend (`frontend/src/`), prioritized P0/P1/P2. Written up
after the keyboard-first-tabs / command-palette / UI-pattern-rules work (see git history around
2026-10-25); several items below are now caught automatically by
`scripts/check-ui-patterns.mjs` (see [docs/rules/ui-patterns.md](rules/ui-patterns.md)) so they
can't silently regress even though the backlog of existing hits isn't fully cleared yet — each
item says which rule, if any, now tracks it.

This document records findings; it does not fix them. Each item is sized to be one PR.

## P0 — fix before release

1. **Monaco loads from a CDN at runtime — the SQL editor is dead offline.**
   Nothing in the codebase calls `loader.config(...)` for `@monaco-editor/react`. With no config,
   the loader's default (`https://cdn.jsdelivr.net/npm/monaco-editor@.../min/vs`) is used, so the
   SQL editor, log viewers, the JSON viewer, and the diff editor won't load without internet
   access — unacceptable for a desktop app that should work offline, and it loads third-party
   code into the app with no CSP in `index.html`.
   **Fix:** bundle Monaco locally (`loader.config({ monaco })`, local ESM workers) and add a CSP.

2. **One root `ErrorBoundary`, no recovery.** `src/main.tsx` wraps the whole app in
   `src/components/layout/ErrorBoundary.tsx`. Any render error anywhere (result grid, Monaco, the
   ERD, assistant markdown, settings) replaces the entire IDE with an error screen that has no
   Reload button and shows the raw `error.message`. Its own text says "logged to the console,"
   but a production Wails build has no console the user can see.
   **Fix:** per-zone error boundaries (editor group, result panel, sidebar panels, assistant,
   settings) with a Retry/Reload action, and route `appLogger` output to the backend log so
   "logged" means something in production.

3. **`AppLockOverlay` has no focus trap — Tab and shortcuts reach the app behind the lock
   screen.** `src/App.tsx` renders `AppLockOverlay` on top of a fully mounted `AppShell`; the
   overlay has no `inert`, no focus trap, and no `role="dialog"`/`aria-modal`. The global shortcut
   dispatcher (`useGlobalShortcuts.ts`) isn't gated on `app_locked` either — only the lock command
   itself checks it. Both a security gap and an accessibility gap.
   **Fix:** set `inert` on the `AppShell` root while locked, and short-circuit the shortcut
   dispatcher on `app_locked`.

## P1

4. **Raw errors reach users through toasts.** ~55 sites put `${error}`/`${String(err)}` directly
   into a toast message (e.g. `gitMode.tsx`, `ProjectWizard.tsx`, `AppMenu.tsx`,
   `useWritePreview.ts`, `SourceControlPanel.tsx`) instead of routing through
   `lib/errors.ts`'s `getErrorMessage`. **Tracked**: `ui-no-raw-error-toast` (migration, promotes
   to critical 2026-12-31) — can't grow past today's count, but the existing ~45 remaining hits
   still need a cleanup pass (`node scripts/check-ui-patterns.mjs` lists them).

5. **Swallowed promise failures.** ~12 `.catch(() => {})` sites, including force-quit autosave
   (`src/App.tsx`, `useBeforeCloseGuard.ts` — possible silent data loss) and toast/notification
   action handlers. No global `unhandledrejection`/`onerror` handler exists anywhere.
   **Fix:** audit each site for whether failure should be visible; add a last-resort global
   handler that at least logs.

6. **Load failures show a toast only, no inline retry.** `DDLInfoView.tsx`, `IndexInfoView.tsx`
   and others toast-and-leave-blank on a failed fetch. Only one real Retry button exists in the
   whole app (`SettingsLicense.tsx`). `EmptyPanelState` is used in exactly one file; several
   panels (`CategoryList.tsx`, `AssistantRecentChats.tsx`) `return null` when empty instead.
   **Tracked** for the loading-indicator half of this (`ui-no-adhoc-spinner`, migration,
   2027-01-31); the retry/empty-state half isn't yet — the rulebook names `DataLoading`/
   `DataEmpty`/`DataError` as the pattern (docs/rules/ui-patterns.md § Feedback) but nothing
   enforces it yet.

7. **One 2.5 MB JS chunk, no code splitting.** Confirmed via a real `vite build`
   (`dist/assets/index-*.js`, 2.5 MB / 769 KB gzipped). No `React.lazy`/`Suspense` anywhere;
   `@xyflow/react`+dagre (ERD), `@xterm/xterm`, `react-markdown`, and the full `SettingsView` all
   load at startup. `vite.config.ts` has no `manualChunks`. `src/styles/fonts.css` pulls in 4
   font families at 2-3 weights each (124 font files in the built output, including Arabic and
   Braille subsets).

8. **52 whole-store Zustand subscriptions cause extra re-renders.** `useSettingsStore()`,
   `useConnectionStore()`, `useEditorStore()` etc. called with no selector, including at
   `src/App.tsx` (root) and `Toolbar.tsx`/`StatusBar.tsx`. `QueryGroup.tsx` and `QueryTabs.tsx`
   already document why to avoid this pattern — it's known, just not consistently applied.

9. **Accessibility gaps.**
   - Icon-only buttons with neither `aria-label` nor `title`. **Tracked**:
     `ui-icon-button-needs-label` (migration, promotes to critical 2026-12-31); ~19 pre-existing
     hits remain (`ConnectionPicker.tsx`, `SourceControlPanel.tsx`, `ExplorerRow.tsx`,
     `BlobViewer.tsx`, …).
   - Status shown by color alone with no accessible name. Partially fixed in this pass — the
     `TabStrip`/`TabStripItem` primitive's dirty/running indicators now carry
     `role='status' aria-label=…` (`components/ui/tab-strip.tsx` consumers); other hand-rolled
     dots elsewhere (`AppMenu.tsx`, remaining `ResultBottomPanelTabBar`-adjacent code) still need
     the same treatment.
   - `ConnectionPicker.tsx` is a hand-built modal (fixed overlay + its own Escape listener) with
     no focus trap, no focus return, no dialog role — should move onto the shared `Dialog`.
   - `FocusZoneId` (`lib/focusZoneRegistry.ts`) only covers `explorer`, `editorToolbar`,
     `resultGrid`, `tabStrip`, `erd`. No zone for the Monaco editor body, sidebar panels
     (bookmarks, source control, logs), the secondary sidebar, the activity panel, the terminal,
     or the status bar — each would need the same TABS-mode-style recipe documented in
     `docs/ui-interaction-contract.md § Keyboard-first`.

10. **Button variant misuse.** **Fixed**, not just tracked: `docs/rules/ui-patterns.md` defines
    the variant-by-role table, `scripts/check-ui-patterns.mjs` enforces `variant`/size explicitly
    on every Button and at most one `variant='default'` per action group (both critical, 0
    violations), and the known outlier dialogs from the original pass (`CsvImportDialog`,
    `AssistantRowApproval`, `AssistantComposer`, `ResultRowFetchControls`, `FKDetailSheet`) were
    corrected. Remaining migration-severity hits (`ui-cancel-is-ghost`, `ui-button-no-geometry-
    classname`) are tracked with deadlines; `node scripts/check-ui-patterns.mjs` lists today's set.

11. **Tests skip the riskiest code; no E2E.** Coverage thresholds (27-30%) only measure `lib`,
    `services`, `stores`, `platform`. No test references `MonacoEditor.tsx`, `SchemaDiffTab.tsx`,
    `useDataTableInteractions.ts`, or `sqlCompletionBuilder.ts`. `features/onboarding` (11 files),
    `platform` (68 files, 3 tests), `components/ui` (37 files, 9 tests) are thin. No Playwright/
    Cypress anywhere.

## P2

12. **No linter.** No ESLint/Biome config or dependency, only Prettier — so the 23
    `eslint-disable` comments in the codebase (19 for `react-hooks/exhaustive-deps`) do nothing;
    real hook-dependency bugs (e.g. `DDLInfoView.tsx`) go unnoticed. TypeScript is `^4.6.4`, old.

13. **`any` and raw `console.*`.** 17 non-test `any`, mostly `settingsStore.ts`'s
    `(prefs as any).*` (suggests generated models are stale). 56 `console.*` calls bypass
    `appLogger` (worst: `BookmarkTab.tsx`, `MonacoEditor.tsx`, `QueryGroup.tsx`).

14. **Dead primitives in `components/ui`.** `accordion`, `slider`, `collapsible`, `Indicator`
    have no consumers outside `components/ui` itself. `ui/toast.tsx` (Radix toast) has no
    consumers at all but is still exported from `ui/index.ts` and `@radix-ui/react-toast` stays a
    dependency. Candidates for deletion, or for an actual first consumer.

15. **Styling consistency (mostly fine; a few clusters).** ~112 Tailwind arbitrary values in
    feature code (64 literal px/%/rem) — `text-[10px]`/`text-[11px]` next to the `text-label`/
    `text-small` tokens; worst files `ConnectionPicker.tsx`, `LogEntryRow.tsx`, `BookmarkTab.tsx`.
    80 inline `style={{` objects, mostly table column widths in `TemplatesTable.tsx` and
    `ForeignKeysTable.tsx` that should use the shared table primitive instead. Two magic z-index
    values bypass the `z-overlay`/`z-modal` tokens (`AppLockOverlay.tsx`, `StartupGate.tsx`).
    Lucide icon sizes vary across 14 distinct values with no icon-size token. Pill shapes outside
    `Chip`: **tracked** (`ui-no-pill-outside-chip`, migration, 2027-01-31); `ObjectKindToggleBar`
    was migrated onto `Chip` in this pass as the reference example, ~15 other files still use a
    raw `rounded-full`.

16. **No i18n.** No i18n library; ~270 literal `placeholder`/`title`/`aria-label` strings plus
    200+ JSX text lines are hardcoded in English (one exception: the rename-duplicate error in
    `TabBar.tsx` is already in Vietnamese, suggesting i18n was never deliberately scoped out).

17. **Large lists without virtualization.** Only the result grid and the explorer list use
    `useVirtualizer`. Plain `.map()` elsewhere: `AuditLogView.tsx`, `SchemaDiffTab.tsx`,
    `TemplatesTable.tsx`, `ScriptSearchResults.tsx`, `ActivityPanel.tsx`.

18. **Fat files** (cross-link [docs/TECH-DEBT.md](TECH-DEBT.md) for the planned refactor
    direction before touching any of these): `TableInfo.tsx` (1128), `MonacoEditor.tsx` (1049),
    `shortcutRegistry.ts` (1039, grew further in this pass — TABS mode added real functionality,
    not bloat, but it's now a stronger refactor candidate), `SchemaDiffTab.tsx` (950),
    `SettingsView.tsx` (942), `useDataTableInteractions.ts` (922), `sqlCompletionBuilder.ts`
    (782), `IndexInfoView.tsx` (731), `resultSelectionActions.ts` (727).

19. **Checked and fine, no action needed:** both `dangerouslySetInnerHTML` uses escape their
    input; `prefers-reduced-motion` is handled; no native `<select>`/`<textarea>` bypasses the
    design-system primitives; startup has a hydration timeout so it can't hang forever.

## How to keep this list from growing

- A new UI surface follows [docs/rules/ui-patterns.md](rules/ui-patterns.md); the checker fails
  the build on the rules it covers (Button shape, single-primary-per-group, hand-rolled tabs).
- A new keyboard-first zone follows the TABS-mode recipe in
  [docs/ui-interaction-contract.md](../docs/ui-interaction-contract.md) § Keyboard-first.
- Items 4, 6, 9, and 15 above have a migration-severity rule already watching them — clearing the
  existing hits before each rule's deadline is lower-risk than doing it all at once later.
