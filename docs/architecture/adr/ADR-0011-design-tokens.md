# ADR-0011: Tailwind CSS 4 with semantic CSS tokens and logical properties

Status: Accepted
Date: 2026-12-12

## Context

We need a consistent premium design system, light/dark themes, RTL/LTR, and no hardcoded palette scattered across pages.

## Decision

Define semantic CSS custom properties (surface, text, border, accent, status colors, radius, shadows) in `packages/design-tokens`, exposed to Tailwind CSS 4 via `@theme inline`. Components use semantic classes (`bg-surface`, `text-muted`, `border-subtle`). RTL uses logical utilities (`ms-*`, `me-*`, `text-start`). Shared UI primitives live in `packages/ui`.

## Alternatives Considered

- shadcn/ui copy-in components: useful patterns, but we need shared workspace components; build equivalent accessible primitives.
- Inline Tailwind palette classes: token drift and dark-mode duplication.
- CSS-in-JS: runtime cost and convention mismatch.

## Consequences

Tokens are the only color source. Both apps consume the same CSS. Component additions require docs and accessibility states.

## Affected Components

`packages/design-tokens`, `packages/ui`, `apps/*/app/globals.css`, design docs.
