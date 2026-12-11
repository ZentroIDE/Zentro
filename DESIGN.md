---
name: Zentro
description: A calm, dense desktop SQL IDE where colour is reserved for environment and danger.
colors:
  zentro-green: "#0e7451"
  zentro-green-text-dark: "#3ecf8e"
  app-dark: "#1f1f1f"
  panel-dark: "#181818"
  elevated-dark: "#2b2b2b"
  overlay-dark: "#252526"
  text-dark: "#cccccc"
  text-dark-strong: "#e8e8e8"
  text-dark-secondary: "#9d9d9d"
  text-dark-muted: "#8b949e"
  app-light: "#ffffff"
  panel-light: "#f8f8f8"
  elevated-light: "#f3f3f3"
  text-light: "#3b3b3b"
  text-light-strong: "#1f1f1f"
  text-light-secondary: "#5e5e5e"
  text-light-muted: "#6e6e6e"
  border-light: "#e5e5e5"
  success-dark: "#89d185"
  success-light: "#2e7d2a"
  warning-dark: "#cca700"
  warning-light: "#bf8803"
  destructive-dark: "#c92a2a"
  destructive-light: "#cd3131"
  env-dev: "#0078d4"
  env-staging: "#b45309"
  env-production: "#c92a2a"
typography:
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.35
  section:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.35
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  small:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.3
  code:
    fontFamily: "ui-monospace, 'Cascadia Code', Menlo, Consolas, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.4
  grid:
    fontFamily: "'JetBrains Mono', ui-monospace, 'Cascadia Code', Menlo, Consolas, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: "3px"
  md: "6px"
  lg: "10px"
  xl: "16px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  "10": "40px"
components:
  button-primary:
    backgroundColor: "{colors.zentro-green}"
    textColor: "{colors.app-light}"
    rounded: "{rounded.sm}"
    height: "24px"
    padding: "0 8px"
  button-secondary:
    backgroundColor: "{colors.elevated-dark}"
    textColor: "{colors.text-dark}"
    rounded: "{rounded.sm}"
    height: "24px"
    padding: "0 8px"
  button-destructive:
    backgroundColor: "{colors.destructive-dark}"
    textColor: "{colors.app-light}"
    rounded: "{rounded.sm}"
    height: "24px"
    padding: "0 8px"
  input:
    backgroundColor: "{colors.elevated-dark}"
    textColor: "{colors.text-dark}"
    rounded: "{rounded.md}"
    height: "24px"
    padding: "0 8px"
  chip:
    backgroundColor: "{colors.panel-dark}"
    textColor: "{colors.text-dark}"
    rounded: "9999px"
    height: "28px"
    padding: "0 10px"
---

# Design System: Zentro

## Overview

**Creative North Star: "The Quiet Control Room"**

Zentro looks like a control room at night: neutral, dense, and still. Nearly everything is grey on grey so that the few things that carry meaning can be seen from across the room. Colour is a signal and is spent on exactly three jobs: the single primary action, the environment you are working in, and anything that can destroy data. Everything else stays quiet.

The system is deliberately close to a code editor (VS Code Dark Modern and Light Modern surfaces, 13px base text, 24px controls, 4px spacing) because the people using it spend hours in it and already read that grammar fluently. Density is a feature. Calm comes from restraint and alignment, not from whitespace.

Light and dark are equal citizens, and users can swap accent, fonts, base size and density; the system is built so that every one of those overrides lands on a single token and the rest follows. The optional Solarized presets keep the published palette except for secondary and muted text, which are moved to the nearest values that reach 4.5:1.

**Key Characteristics:**
- Neutral surfaces; colour only for the primary action, the environment, and danger.
- Compact by default (24px controls, 13px text), with comfortable and spacious density as user options.
- Flat and hairline-separated; shadows are for things that float.
- One primary action per surface.
- Tabular, monospaced data; proportional UI chrome.

## Colors

A near-monochrome editor palette with one green and three environment colours.

### Primary
- **Zentro Green** (#0e7451): the one brand colour, user-overridable. Fills the primary button, marks selection and focus, and drives link and info tones. On dark surfaces, text and outlines that use it switch to a lighter green (#3ecf8e) so they stay readable; the fill stays #0e7451.

### Neutral
- **App Surface** (#1f1f1f dark, #ffffff light): editor and main-area background.
- **Panel Surface** (#181818 dark, #f8f8f8 light): sidebars and panels. Darker than the app on dark, lighter on light.
- **Elevated Surface** (#2b2b2b dark, #f3f3f3 light): secondary buttons, inputs, skeleton.
- **Overlay Card** (#252526 dark, #ffffff light): menus and popovers. Dialogs sit on the App Surface.
- **Body Text** (#cccccc dark, #3b3b3b light); **Emphasised Text** (#e8e8e8 / #1f1f1f); **Secondary Text** (#9d9d9d / #5e5e5e); **Muted Text** (#8b949e / #6e6e6e). All four tiers meet 4.5:1 on the app, panel and elevated surfaces.
- **Hairline** (8% of body text over the surface): panel seams and grid lines. Derived from text colour so it keeps the same perceived weight in every theme.
- **Control Border** (48% of body text over the app surface on dark, 60% on light): the boundary of inputs, selects, checkboxes and radios. The one border that must reach 3:1, so it is deliberately heavier than a hairline.

### Status
- **Success** (#89d185 dark, #2e7d2a light), **Warning** (#cca700 / #bf8803), **Destructive** (#c92a2a dark, #cd3131 light). Each has a tinted background and border derived by mixing the status colour into transparent.
- Each status colour has a text companion (`--status-*-text`), derived from it: lightened on dark, darkened on light. Text utilities (`text-destructive`, `text-warning`, `text-success`, `text-info`, `text-primary`) read the companion; background and border utilities keep the fill.

### Environment (fixed, not themeable)
- **Development Blue** (#0078d4), **Staging Amber** (#b45309), **Production Red** (#c92a2a). These identify where you are. They do not change with theme or preset. As text on their own tint they use a derived companion (`--env-text-*`) so the label holds 4.5:1.

### Named Rules
**The Three Jobs Rule.** Saturated colour appears only to mark the primary action, the environment, or danger. If a new use fits none of the three, it is neutral. One deliberate exception: the status bar fill is the connection state (green connected, amber disconnected, red failed, accent connecting), by the owner's decision; its text takes the readable solid-text colour for each fill.

**The Red Is Reserved Rule.** Red means delete, drop, or irreversible. Production's red is an identity and may appear as a wash and ring; destructive red is an action. Neither is used for "important".

**The Never Colour Alone Rule.** State is paired with text, an icon, or a shape. One deliberate exception: the result grid's edited, new and deleted states are carried by tint alone, because additions to a dense grid read as noise; the state is exposed to assistive technology as hidden text instead.

**The No Alpha Text Rule.** Emphasis is lowered with a text tier (secondary, then muted), never with an alpha modifier or opacity. Both tiers are tuned to 4.5:1; any alpha on top of them falls under it.

**The Fill Is Not Text Rule.** A colour tuned to sit under white text (the accent, the red) is too dark to be text on a dark surface. Text takes the companion token, never the fill.

## Typography

**UI Font:** the system sans stack (-apple-system, Segoe UI, Roboto), overridable by the user.
**Code Font:** the system monospace stack, overridable by the user.
**Grid Font:** JetBrains Mono (bundled), for result-grid cells only.

**Character:** The platform's own face, so the app feels native on every OS, with a mono grid that separates 0/O and 1/l/I at small sizes.

### Hierarchy
All sizes scale from the user's base size. The pixel values in the frontmatter are the result at the 13px default.
- **Title** (500, 1.385×, 1.35): dialog, sheet, drawer headings.
- **Section** (500, 1.077×, 1.35): panel and section headings.
- **Body** (400, 1×, 1.45): reading text and descriptions.
- **Small** (400, 1×, 1.4): controls, nav items, row titles. Same size as body; hierarchy comes from weight and colour, not size.
- **Label** (500, 0.846×, 1.3): field labels, captions, badges, dense hints.
- **Code** (400, 1×, 1.4): SQL and inline code.

### Named Rules
**The Five Roles Rule.** Type uses these roles through their utilities (`text-title` … `text-label`). No pixel sizes, no `text-[11px]`.

**The Tabular Data Rule.** Anything in the result grid is monospaced with tabular numerals.

**The Fixed Grid Rule.** The result grid is the one place type is fixed in pixels (12px cells, 10px chrome) and does not follow the base size: its 20px rows and column auto-width are tuned to that size.

## Layout

Panels sit in a shell with an 8px gap and 12px panel padding; the toolbar is 32px tall. Spacing is a 4px scale (4, 8, 12, 16, 20, 24, 32, 40) and flexes with density: comfortable and spacious raise control height to 28px and 32px and widen the gaps. Content max-width is 1280px for reading surfaces; editors and grids fill their panel.

Structure is one header, then rows or groups. Groups are named with a title and separated by space, not by borders or nested cards. Text comes first and the control sits beneath it, so no one scans sideways for the button that belongs to a paragraph. Layout uses rem-based tokens and flexes, so user font size and zoom are honoured.

## Elevation & Depth

Flat by default. Surfaces are told apart by tone (panel, app, elevated) and by a hairline, not by shadow. Shadows exist only for things that leave the page.

### Shadow Vocabulary
- **Small** (`0 1px 3px rgb(0 0 0 / 28%), 0 8px 18px rgb(0 0 0 / 16%)`): the lightest lift, used by a couple of feature overlays; no core primitive uses it.
- **Medium** (`0 2px 8px rgb(0 0 0 / 28%), 0 16px 30px rgb(0 0 0 / 24%)`): the working shadow. Menus, popovers, selects, tooltips, toasts and dialogs all use it.
- **Large** (`0 4px 16px rgb(0 0 0 / 34%), 0 24px 52px rgb(0 0 0 / 26%)`): the command palette only.

The light theme uses cooler, softer versions of all three.

### Named Rules
**The Flat Until It Floats Rule.** A shadow means the element sits above the page and can be dismissed. Nothing in the flow of a panel carries one.

## Shapes

Small, quiet corners: 3px on buttons, 6px on inputs, cards and most containers, 10px and 16px for large surfaces. Corners are never the point. The one pill shape (`rounded-full`) belongs to filter and state chips and nothing else. The document tab strip is the one signature shape: tabs are top-rounded only, and the active tab fuses into the content below it with concave shoulders.

## Components

All controls come from `frontend/src/components/ui`; feature code never uses native form controls.

### Buttons
- **Shape:** 3px radius, 24px tall by default, 20px micro, 24px square icon-only.
- **Primary (`default`):** Zentro Green fill, white text, no border. One per surface.
- **Secondary:** elevated fill with a hairline border. Bare `<Button>` is this, not primary.
- **Outline:** transparent with a green border and text, for a visible secondary action with no primary nearby.
- **Ghost:** transparent until hover. Cancel, toolbar and row icon actions; negative actions use ghost with a destructive tone.
- **Destructive (filled red):** only for extremely dangerous, hard-to-undo actions such as dropping data.
- **Dialogs:** sit on the App Surface with the medium shadow.
- **Focus:** an opaque 2px ring in the accent text colour with a 1px offset, at least 3:1 against every surface. Loading is `state='loading'` with `aria-busy`.
- **Micro:** 20px tall with an invisible 2px halo, so the pointer target is 24px.

### Inputs / Fields
- **Style:** elevated fill, Control Border, 6px radius, 24px tall.
- **Focus:** the border becomes the full-strength accent text colour; there is no glow ring.
- **Error / Disabled:** error adds a destructive border and soft ring; disabled drops to 50% opacity.

### Chips
- **Style:** 28px pill, hairline border, body text. Selected adds the tinted selected background and selected border, with `aria-pressed`. Used for filters and toggles only. A removable chip is removed with Delete or Backspace.

### Tab strip
- **Style:** 28px bar tinted toward body text; inactive tabs in secondary text (never dimmed by opacity), active tab on the card surface with text in the accent text colour.

### Menus and command palette
- **Style:** overlay-card surface with the medium shadow (large for the command palette); items highlight with the hover tint, destructive items are red with a red-tinted hover.

### Result grid (signature)
- **Style:** JetBrains Mono cells with tabular, slashed-zero numerals on hairline grid lines, zebra rows at a 4% tint, selected row at 8% accent and selected cell at 14% with an accent border. An edited cell tints amber, a draft row green, a deleted row red. The tint is the only visual cue: no strike-through, no marks in the index column, no italics, no reduced opacity. Assistive technology receives the state as hidden text on the index cell.

### Environment indicator (signature)
- **Badge:** a solid fill in the environment colour with white text, the same in every theme.
- **Toolbar:** tinted toward the environment colour.
- **Window edge:** Staging and Production draw an inset 4px ring around the whole window (or a 28px inward glow, by user setting). Development draws nothing.
- **Dialogs:** confirm dialogs in Staging and Production take a tinted wash of the environment colour.

## Do's and Don'ts

### Do:
- **Do** give each surface at most one primary action, and put Cancel (ghost) to its left.
- **Do** take every colour, space, radius and type size from a token; prefer the canonical name over a legacy alias.
- **Do** check both themes and a narrow window, and give every icon-only control an `aria-label` or `title`.
- **Do** keep a visible focus ring on everything clickable; use the one from `contract.ts`.
- **Do** honour reduced motion: decorative loops stop, entrances keep their fade and lose the travel, indeterminate progress keeps a slow breath.
- **Do** ask for confirmation in proportion to the damage: inline in a row, a blocking dialog for destructive actions, the write-confirm dialog for anything that previews SQL.

### Don't:
- **Don't** build a SaaS dashboard: no nested cards, gradients, oversized radii, or decorative whitespace.
- **Don't** build an old-style database IDE: no thick icon toolbars, no heavy border around every panel, nothing competing for the same attention.
- **Don't** spend red or amber on ordinary things. Warnings that appear everywhere teach people to ignore the real one.
- **Don't** put an action behind a modal when an inline confirm, an undo, or no confirmation would do.
- **Don't** use a hex value, an arbitrary `z-index`, or a pixel font size in feature code.
- **Don't** use pure black or white for text, or lower the opacity of the foreground to make secondary text.
- **Don't** dim text with alpha (`text-muted-foreground/50`, `opacity-50`); use `text-muted-foreground` or `text-text-muted`.
- **Don't** paint text with a fill token (`--status-destructive`, `--interactive-primary`); use its text companion.
- **Don't** use a pill or a native `<button>`, `<input>` or `<textarea>` outside `components/ui`.
