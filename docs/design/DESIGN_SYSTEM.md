# Design System

## Identity

AbarHost feels calm and precise: warm neutral canvas, ink text, a restrained indigo-violet accent, teal/success, amber/warning, rose/danger. Dense but breathable layouts. Few borders, soft elevation, no decorative gradients.

## Tokens

Defined in `packages/design-tokens/src/tokens.css` and consumed by Tailwind 4 (`@theme inline`). Values are HSL channel triples so opacity modifiers work.

| Token | Purpose |
| --- | --- |
| `--canvas` | App background, warm neutral |
| `--surface`, `--surface-2`, `--surface-3` | Cards, inset areas, overlays |
| `--ink`, `--ink-soft`, `--ink-muted`, `--ink-faint` | Text hierarchy |
| `--line`, `--line-strong` | Hairlines and input borders |
| `--accent`, `--accent-soft`, `--accent-ink` | Primary actions/brand |
| `--success`, `--warning`, `--danger`, `--info` (+ `-soft`) | Semantic status |
| `--radius-sm/md/lg/xl` | 6/10/14/20px |
| `--shadow-xs/sm/md` | Restrained elevation |
| `--font-sans` | Vazirmatn for fa, Inter for en fallback |
| `--font-mono` | JetBrains Mono / ui-monospace |

Dark theme overrides are applied via `[data-theme="dark"]`. No page may hardcode hex colors; use semantic classes/components.

## Typography

- Persian: Vazirmatn (variable), line-height 1.75 for body, 1.35 for headings; `font-feature-settings` enabled.
- English: Inter fallback.
- Scale: 12 (caption), 13 (label), 14 (body-sm), 15 (body), 17 (subtitle), 20 (h3), 24 (h2), 32 (h1 display). Weights 400/500/600/700.
- Technical values: monospace, `dir=ltr`, left-aligned, tabular numerals.
- Numbers use `font-variant-numeric: tabular-nums` in tables/metrics.

## Spacing & layout

4px base; common steps 4/8/12/16/20/24/32/40/48/64. Page max-width 1280px, 24px desktop gutters, 16px mobile. Card padding 20–24px. Sidebar 264px desktop; mobile sheet.

## Components

Button (primary/secondary/ghost/danger, sm/md, loading), Input/Textarea/Select/Checkbox/Switch, FormField with error/help, Card/StatCard, Badge/StatusPill, Table (responsive, sticky header, empty), Tabs, Dialog/AlertDialog, Sheet, DropdownMenu, Tooltip, Toast, Skeleton, Progress, EmptyState, ErrorState, Stepper, Chart, LogViewer, Terminal, CopyField, PageHeader, Breadcrumbs.

Each interactive component: hover, focus-visible ring, disabled, loading, and RTL-correct icons. Dialogs trap focus and restore it; ESC closes non-destructive dialogs.

## Motion

120–220ms ease-out for UI feedback; no looping/decorative motion. Respect `prefers-reduced-motion`. Status changes may crossfade; avoid layout jank.

## Accessibility

WCAG AA contrast in both themes, 44px touch targets on mobile, semantic headings, labels tied to inputs (not placeholder-only), `aria-live` for async errors/toasts, visible focus, keyboard-operable menus/dialogs/tabs.

## Themes

Theme: `system | light | dark` stored in `localStorage` + cookie; `<html data-theme>` set server-side from cookie with a no-flash inline script fallback. Locale: `fa | en` cookie/profile; `<html lang dir>` updated accordingly.

## Current implementation

Tokens, Button, Card, Badge/StatusPill, Input, FormField, Alert, EmptyState, Skeleton, PageHeader, StatCard, Dialog, CodeValue, Avatar, Table, Tabs, Stepper, LogViewer, Sparkline and Sonner toaster exist in `packages/ui` + both apps. Component showcase route `/design` exists only in development. Interactive terminal intentionally deferred to Phase 10. See `docs/design/COMPONENT_LIBRARY.md` for the live inventory and verification state.
