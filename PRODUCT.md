# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Zentro ships as a Wails v2 desktop app (Windows, macOS, Linux). The interface is a React +
TypeScript web UI rendered in the system webview, with its own design language rather than a
per-OS native one.

## Users

Three audiences, treated as equals. No surface may assume only one of them.

- **Developers** who write and run SQL daily against development, staging and production
  databases while building software.
- **Analysts** who query, read and export data to answer questions.
- **Database operators** who inspect and change live data and schema, where a mistake is costly.

All three work inside a project that groups connections by environment, and all three can reach a
production database from the same window they use for a scratch query.

## Product Purpose

Zentro is a desktop SQL IDE for PostgreSQL, MySQL, SQL Server and SQLite. It exists so that
people who work with data can write, run and track SQL in one app without a mistyped statement
damaging a database that matters. Success is a user who runs queries all day, including against
production, and is stopped only when a statement is actually dangerous.

## Positioning

Safety is the product's spine. Every query passes through environment-aware guards before it
reaches a database, and Production is always held at the strictest Safety Level and cannot be
lowered. Being free, cross-platform and AI-capable are benefits, not the position.

## Operating Context

- A **project** holds connections grouped into three environments: Development, Staging,
  Production. The Toolbar's Active Environment is the execution target for Query tabs; Table and
  Catalog tabs stay pinned to the environment they were opened in.
- Daily work happens in the SQL editor (autocomplete, inline diagnostics, quick fixes), the
  schema explorer and ERD, and the result grid (paginated, with CSV, JSON and SQL-insert export).
- Before a risky statement runs, Preflight decides which ceremonies it needs: unlock,
  type-to-confirm, cooldown, reason, snapshot. Writes to Production need a time-boxed Production
  Unlock.
- Each project has Source Control: saved scripts and schema snapshots are versioned with history
  and diffs.
- The AI assistant talks only to the model endpoint the user configures with their own key.
- Light and dark themes are both first-class.

## Capabilities and Constraints

- **Terminology** is defined in [CONTEXT.md](CONTEXT.md) and is binding, including its "avoid"
  lists (Environment, Production, Active/Pinned Environment, Safety Level, Safety Floor,
  Execution Policy, Strong Confirmation, Write Safety, Preflight, Production Unlock, Source
  Control, Welcome, Open Project Folder).
- **Safety Floor**: Production's Safety Level is always `strict`. The backend resolves the
  Execution Policy; the frontend only renders it.
- **Editions**: Zentro Community Edition is the free core under GPL-3.0-only. The official Zentro
  build adds Pro (unlimited projects, stronger write-safety guardrails, schema rollback, app
  lock, secret vault, PII detection, query-statistics panel) with a 30-day trial.
- **AI and data**: bring-your-own-key AI is free on every plan and never routed through a
  Zentro-operated server. Row data does not leave the machine through a cloud model by default.
  Data protection is never sold as an upsell.
- **Network**: the Community Edition contacts Zentro's servers only for an update check, which
  can be turned off. The official build also calls the license server.
- **UI constraints**: controls come from the design-system primitives in
  `frontend/src/components/ui`; colours, spacing, type and radius come from tokens. See
  [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md).
- **Undecided**: whether analysts need surfaces of their own (BI, dashboards) or the same ones as
  developers and operators.

## Brand Commitments

- Name: **Zentro**. "Zentro Community Edition (CE)" names the build from the public source;
  "Zentro" alone always means the official build.
- App icon: `build/appicon.png`.
- The interface stays calm. Red is reserved for actions that delete or break something, and
  environment colours tell people where they are; neither is decoration.

## Evidence on Hand

- Editor screenshot: `docs/images/screenshot-editor.png`.
- App icon: `build/appicon.png`, `frontend/src/assets/images/appicon.png`.
- Database logos: `frontend/src/assets/images/`.
- Release history: [CHANGELOG.md](CHANGELOG.md). Current stable release v0.10.0, 2026-10-23.
- There are no testimonials, customer names, usage numbers, benchmarks or press. Future work
  must not invent them.

## Product Principles

1. **The guard decides first.** Nothing reaches a database without passing the safety checks for
   its environment. No design may route around them or make them easy to dismiss by habit.
2. **Production is an identity, not a setting.** It is always strict, and the user always knows
   when they are in it.
3. **Danger is signalled only where it is real.** Ceremony and warning are spent on destructive
   statements, so they keep their meaning. Ordinary work stays quiet.
4. **Privacy is the floor, not a feature.** What leaves the machine is visible to the user, and
   protecting data is never a paid tier.
5. **One tool for three roles.** A developer, an analyst and a database operator must each be
   able to do their job without learning the other two's.

## Accessibility & Inclusion

Target: **WCAG 2.2 AA**. Everything clickable is reachable by keyboard with a visible focus ring
and an accessible name; state (selected, pressed, busy, disabled) is exposed to assistive tech;
text meets contrast in both light and dark themes.
