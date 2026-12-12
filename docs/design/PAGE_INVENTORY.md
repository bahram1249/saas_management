# Page Inventory

Status reflects real routes in the repo. `⬜` pages are planned; do not present them as shipped.

## Customer portal (`apps/customer-web`)

| Route | Purpose | Status |
| --- | --- | --- |
| `/` | Marketing/redirect to dashboard or login | ✅ |
| `/login` | Email/password sign-in | ✅ |
| `/register` | Account creation | ✅ |
| `/forgot-password` | Request reset | ✅ |
| `/reset-password` | Set new password with token | ✅ |
| `/dashboard` | Workspace overview: projects, services, costs, alerts | ✅ (real data, empty states) |
| `/projects` | Project list + create | ✅ |
| `/projects/[projectId]` | Project workspace, environments, service cards/actions, custom-container dialog | ✅ |
| `/projects/[projectId]/settings` | Rename/delete project | ✅ |
| `/team` | Members, invitations, roles | ✅ |
| `/tokens` | API tokens | ✅ |
| `/settings` | Profile, locale, theme, security | ✅ |
| `/invitations/[token]` | Accept invitation | ✅ |
| `/notifications` | Notification center | ⬜ |
| `/projects/[projectId]/services/new` | Service wizard | ⬜ |
| `/projects/[projectId]/services/[serviceId]` | Full service details tabs | ⬜ (Phase 06) |
| `/billing` | Plan, wallet, invoices | ⬜ |
| `/design` (dev only) | Design system showcase | ✅ |

## Admin portal (`apps/admin-web`)

| Route | Purpose | Status |
| --- | --- | --- |
| `/login` | Admin-only sign-in | ✅ |
| `/` | Platform overview counters | ✅ |
| `/customers` | Customer management | ⬜ |
| `/servers` | Infrastructure servers, enrollment, maintenance, probe, operations | ✅ |
| `/templates` | Service templates | ⬜ |
| `/operations` | Infrastructure operations | ⬜ |
| `/billing` | Plans/payments/revenue | ⬜ |
| `/audit` | Audit events | ⬜ |
| `/settings` | Platform config | ⬜ |

## Conventions

- Auth pages share a focused centered layout; app pages share the sidebar shell.
- Every route has fa/en strings, loading.tsx where server data is fetched, error boundary, and permission behavior.
- Admin routes require `isPlatformAdmin` server-side; never rely on hidden nav.
