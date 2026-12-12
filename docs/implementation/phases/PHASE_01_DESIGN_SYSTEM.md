# Phase 01 - Design System and UI/UX Foundation

Status: COMPLETED

## Objective

Create the Persian-first visual foundation and reusable component library used by all customer and admin pages.

## Dependencies

Phase 00 design direction and ADR-0010/0011.

## Scope

Semantic tokens, Vazirmatn/Inter typography, light/dark themes, RTL/LTR, shared primitives, app shells, auth screens, dashboard/projects/team/tokens/settings layouts, states, tables/tabs/stepper/log/chart presentation, toast foundation, design showcase.

## Architectural Considerations

Tailwind CSS 4 with semantic tokens; logical properties; accessible native dialog; no hardcoded palette in pages; Vazirmatn-first typography; technical values LTR.

## Implementation Tasks

- [x] TASK-01-001 Semantic design tokens and Tailwind theme mapping
- [x] TASK-01-002 Persian/English localization dictionaries and formatting helpers
- [x] TASK-01-003 Light/dark themes with server cookie and no-flash script
- [x] TASK-01-004 Shared UI primitives (buttons, cards, inputs, alerts, badges, avatars, code values)
- [x] TASK-01-005 Dialog, form field, empty/error/loading states and page header
- [x] TASK-01-006 Customer/auth/admin layouts and responsive navigation
- [x] TASK-01-007 Dashboard and project UI patterns
- [x] TASK-01-008 Tables, tabs, stepper, log viewer, sparkline and toast foundation
- [x] TASK-01-009 Development design showcase route
- [x] TASK-01-010 RTL/LTR, light/dark, mobile and desktop visual verification
- [x] TASK-01-011 Keyboard focus, dialog close and reduced-motion handling
- [x] TASK-01-012 No production mock data in customer/admin routes
- [ ] TASK-01-013 Interactive xterm.js terminal component — DEFERRED to Phase 10 — requires the real PTY/WebSocket flow so it can be verified instead of being a decorative fake.

Task progress: 12/13 completed.

## UI/UX Requirements

All customer/admin routes share the token-based design system; Persian default, English supported; 360/390, 768 and 1440 widths verified; light and dark themes verified.

## Security Requirements

No sensitive values rendered; technical values LTR; forms do not trust client validation; dialogs are keyboard accessible; no fake auth.

## Acceptance Criteria

- Consistent premium visual identity.
- Complete Persian RTL compatibility and working English locale.
- Responsive layouts without horizontal overflow.
- Reusable accessible components; no duplicated visual patterns.
- No production dependence on mock data.

## Required Tests

Playwright production-build verification: 23 checks including RTL, login, project/env CRUD, invitations, tokens, dark theme, English LTR, mobile overflow, admin access; screenshots in /tmp/abarhost-verify. Typecheck and builds pass.

## Verification Results

- 23/23 browser checks passed on 2026-12-12 against production builds.
- Desktop 1440 and mobile 390 screenshots reviewed; sidebar/layout flips correctly for fa/en.
- Dashboard, projects, team, tokens, settings, admin overview verified with real API data.
- No console errors observed after adding the app icon.

## Known Issues

Interactive terminal deferred to Phase 10 (TASK-01-013). Tablet 768 layout is covered by responsive CSS but not separately screenshotted; add in Phase 15 audit.

Deferred tasks:
- TASK-01-013 Interactive xterm.js terminal component: DEFERRED to Phase 10 — requires the real PTY/WebSocket flow so it can be verified instead of being a decorative fake.

## Completion Summary

Phase 01 core complete. Deferred terminal component is tracked for Phase 10 with a real PTY.
