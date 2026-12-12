# Component Library

Shared components live in `packages/ui/src`. Import from `@abarhost/ui`. Pages must not re-implement these patterns.

| Component | File | Status | Notes |
| --- | --- | --- | --- |
| Button | `button.tsx` | ✅ | variants primary/secondary/ghost/danger/outline; loading; sizes |
| Card / CardHeader | `card.tsx` | ✅ | surface, subtle border, compact |
| Badge | `badge.tsx` | ✅ | semantic tones |
| StatusPill | `status-pill.tsx` | ✅ | dot + label + tone mapping helper |
| Input / Textarea / Select | `input.tsx` | ✅ | logical spacing, invalid state |
| FormField | `form-field.tsx` | ✅ | label, hint, error, required |
| Alert | `alert.tsx` | ✅ | info/success/warning/danger |
| EmptyState | `empty-state.tsx` | ✅ | icon, title, description, action |
| Skeleton | `skeleton.tsx` | ✅ | shimmer, reduced-motion safe |
| PageHeader | `page-header.tsx` | ✅ | breadcrumbs, title, actions |
| StatCard | `stat-card.tsx` | ✅ | label, value, trend, icon |
| Dialog primitives | `dialog.tsx` | ✅ | native dialog wrapper, focus/ESC |
| CodeValue / CopyField | `code-value.tsx` | ✅ | LTR technical values + copy |
| Logo / BrandMark | `brand.tsx` | ✅ | AbarHost identity |
| Table primitives | `table.tsx` | ✅ | head/body/row/cell; admin servers + users |
| Tabs | `tabs.tsx` | ✅ | accessible tabs, keyboard arrows/Home/End |
| DropdownMenu | — | ⬜ | workspace switcher uses a custom listbox; generic menu later |
| Toaster/toast | `toast.tsx` | ✅ | Sonner wrapper, token-themed |
| Stepper | `stepper.tsx` | ✅ | visual steps; wizard composition in Phase 06 |
| LogViewer | `log-viewer.tsx` | ✅ | LTR log panel, levels, empty state |
| Terminal | — | ⬜ | xterm.js + real PTY deferred to Phase 10 |
| Sparkline | `sparkline.tsx` | ✅ | SVG chart primitive; only render with real data |
| Progress | — | ⬜ | operation progress UI in Phase 05 |

## Conventions

- Props typed; `className` merge via `cn`.
- Components are presentation-only; no API calls.
- Confirm destructive actions with `ConfirmDialog` (planned).
- Every component supports RTL and dark mode via tokens.
- Keep dependencies minimal; accessible primitives over bespoke keyboard logic.
