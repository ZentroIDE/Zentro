# UI Component Policy (shadcn-first)

`components/ui` is reserved for reusable design-system primitives (shadcn + Radix composition).

Reference: `docs/adr/0005-design-system-contract.md` for the primitive-enforcement ADR.
Reference: `docs/ui-interaction-contract.md` for semantic interaction-state rules and usage.
Reference: `docs/rules/ui-patterns.md` for which `Button` variant to use, when a shape is a pill vs.
an outline vs. a tab, and the feedback/confirm pattern per kind of moment.
Release workflow: `docs/design-system-changelog.md` + `docs/design-system-release-template.md`.

## Rules
- Feature components must consume UI from `@/components/ui`.
- Do not import `@radix-ui/*` directly outside `components/ui`.
- Do not use legacy layout wrappers from `components/layout/Modal` or `components/layout/OverlayDialog`.
- Prefer `Button`, `Input`, `Select`, `Checkbox`, `Switch`, `Slider`, `Dialog/Modal`, `Tooltip`, `DropdownMenu`, `Command`, `Tabs`, `ScrollArea`, `Textarea`, `RadioGroup`.
- Shared primitive API uses `tone`, `state`, `density="compact"` contract.
- Interactive styling must come from `components/ui/contract.ts` recipes and semantic pattern classes, not feature-local `hover:*`, selected-state color mixes, or direct `var(--state-*)` usage.
- Composite API for app shell and settings includes `AppShell`, `Panel`, `FormSection`, `ActionBar`, and `DataEmpty/DataLoading/DataError`.
- Any dialog that renders executable SQL/script preview must use the shared `WriteConfirmDialog` pattern and expose both actions: `Copy Script` and `Open in New Tab`.
- Do not place full script preview content inside alert/risk banners; keep banners summary-only and render the script in the dedicated script section.

## Not Allowed In `components/ui`
- Domain components (connection tree, result tables, editor business widgets).
- Components tied to app stores/services/business logic.

## Native Controls Policy
Native `<button>`, `<input>`, `<textarea>` are blocked by policy for feature UI unless explicitly allowlisted.

Current allowlist:
- `components/layout/OverlayDialog.test.tsx`
- `components/ui/Input.tsx`
- `components/ui/textarea.tsx`
- `components/ui/chip.tsx`
- `components/ui/segmented-control.tsx`

## Guardrails
Run:
- `npm run check:guardrails`

Guardrails enforce:
- No legacy modal APIs
- No legacy form wrappers
- No direct Radix imports outside `components/ui`
- No legacy layout dialog wrappers
- Native-control violations for non-allowlisted files
- `docs/rules/ui-patterns.md`'s rules (`scripts/check-ui-patterns.mjs`, AST-based): every
  `Button` sets an explicit `variant` and a current (non-legacy) `size`; at most one
  `variant='default'` per dialog footer/action group; a pill shape, a hand-rolled tab, an
  ad-hoc spinner, or a raw error in a toast outside `components/ui`

## Sidebar Architecture Policy
- Primary/secondary sidebar shells must render panels from internal `SidebarPanelRegistry`.
- Do not hardcode tab arrays or `SidebarTab` local enum state inside shell components.
- Register built-in panels in one place (`components/sidebar/sidebarPanels.tsx`) and keep shell generic.
- Persist sidebar UI state through `sidebarUiStore` with context key `project + environment`.

Sidebar onboarding checklist:
1. Create panel component under `components/sidebar` (or `components/sidebar/panels`).
2. Add panel default UI state in `sidebarPanelStateDefaults.ts`.
3. Register panel metadata in `sidebarPanels.tsx` (`id`, `side`, `order`, `icon`, `render`, optional `getBadge`).
4. Store panel-local UI state via `useSidebarPanelState`.
