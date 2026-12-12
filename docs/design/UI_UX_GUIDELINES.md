# UI/UX Guidelines

## Principles

1. **Answer the next question.** Every screen states what exists, what needs attention, and the next safe action.
2. **Progressive disclosure.** Default to the common path; advanced settings live in expandable sections or a secondary tab.
3. **Truthful state.** Distinguish runtime, deployment, subscription and operation states; never imply success before verification.
4. **Reversible over destructive.** Confirm destructive actions with the resource name and consequence. Prefer archive/detach where data is involved.
5. **Quiet hierarchy.** One primary action per view; secondary actions in menus.
6. **Technical values are LTR.** Domains, IPs, paths, env keys, image names, logs, commands and connection strings use monospace + `dir=ltr` inside RTL layouts.

## Persian/RTL

- `lang="fa" dir="rtl"` by default; locale switch to English updates both.
- Use logical properties exclusively (`ms/me`, `ps/pe`, `start/end`) — no `left/right` for layout.
- Icons that imply direction (back/next, chevrons) flip; media controls, logos and code do not.
- Mixed strings: wrap Latin identifiers in `<bdi>`/LTR spans; avoid bidi punctuation surprises in tables.
- Numbers: Persian digits in prose/metrics where appropriate; dates Jalali for fa; keep IDs/ports/versions Latin.
- Currency: show «تومان» clearly and derive from IRR internally.

## Page anatomy

- App shell: sidebar + topbar (workspace switcher, search, notifications, theme/locale, account).
- Page header: breadcrumb, title, description, primary action.
- Content max-width 1280; cards in responsive grids (1/2/3 columns).
- Tables collapse to stacked rows on mobile, preserving labels.

## States

Every async surface implements: loading skeleton, empty (explain + CTA), error (human message + retry + code), permission-denied (explain role needed), success feedback (inline/toast). Forms show field-level Persian errors and preserve input on failure.

## Forms

Labels above inputs, required markers, helper text, inline validation on blur and submit, disable submit while pending, prevent double-submit, map API error codes to localized messages. Multi-step dialogs show step count, back/next, review and cost summary.

## Data display

- Status pills combine color + text + icon (not color alone).
- Metrics use compact units and sparklines only when real data exists.
- Never show fake charts or placeholder metrics in production routes.
- Tables: row hover, sortable headers where implemented, pagination, bulk actions only with selection state.

## Copy tone

Direct, calm Persian; avoid jargon where a simple word exists; explain errors with the fix. English mirrors the same tone. No exclamation marks, no blame.

## Responsive

Breakpoints: sm 640, md 768, lg 1024, xl 1280. Sidebar becomes a sheet under lg. Primary actions remain reachable on mobile. Test at 360, 768, 1024, 1440.

## Verification checklist

RTL/LTR, light/dark, 360/768/1440, keyboard, loading/empty/error/permission states, destructive confirmation, focus restoration, no horizontal scroll, no English leakage in fa (except technical values).
