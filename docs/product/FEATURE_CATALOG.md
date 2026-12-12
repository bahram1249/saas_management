# Feature Catalog

Customer-visible capabilities and their real implementation status. Status mirrors `docs/implementation/PROGRESS.md`; when they disagree, the tracker plus verified code wins and this file is corrected.

Legend: ✅ implemented & verified · 🟡 implemented, verification incomplete · ⬜ planned · ⛔ blocked.

## Identity & workspace

- ✅ Register, log in, log out; revocable sessions; secure cookie.
- ✅ Password reset request/complete (dev log mail adapter).
- ✅ Workspace create/switch; membership list.
- ✅ Invite by email token; accept invitation; role changes; remove member (safeguards).
- ✅ Projects and environments with deletion safeguards.
- ✅ API tokens (workspace-scoped, expiry, revoke, secret shown once).
- ✅ Audit event feed (API).
- ⬜ TOTP 2FA.
- ⬜ Email delivery provider, OTP login.

## Infrastructure (platform)

- 🟡 Server registry, roles, labels, maintenance mode (admin API/UI; groups not yet).
- ✅ One-time agent enrollment, hashed per-agent credential, heartbeat/capabilities, revocation.
- ✅ Durable operations with polling, nonce replay protection, idempotent results, timeout retry/failure.
- 🟡 Capacity-aware placement eligibility (service reservation arrives in Phase 05); workload reconciliation deferred to Phase 05.
- ✅ Admin infrastructure screens (servers, enrollment command, probe, operations).
- ⬜ Server groups, dedicated-customer server UX, agent installer/systemd packaging.

## Services

- ⬜ Service templates and creation wizard (next phase).
- ✅ Custom-container lifecycle via agent (create/start/stop/restart/delete, limits, digest, reconciliation, project-page UI).
- ⬜ Persistent volumes and quota enforcement (Phase 07).
- 🟡 Environment variables: scoped project/env/service vars, encrypted secrets, import, precedence and apply/restart verified; protected-path enforcement pending volumes.
- ⬜ Volume quotas and storage UI.
- ⬜ Deployment engine, logs, rollback.
- ⬜ Domains, DNS, TLS.
- ⬜ Backups/restore.
- ⬜ Shared managed SQL Server and object storage.

## Observability

- ⬜ Logs UI, live streaming.
- ⬜ Metrics charts.
- ⬜ Web terminal.
- ⬜ Notifications (in-app).

## Commerce

- ⬜ Plans, prices, subscriptions.
- ⬜ Wallet, invoices, manual/gateway payments.
- ⬜ Entitlement enforcement.
- ⬜ Admin revenue/profitability.

## Customer experience

- ✅ Persian-first RTL portal shell, dashboard overview from real API data (empty states when no resources).
- ✅ Project/environment CRUD UI.
- ✅ Team and API token management UI.
- ✅ Settings/profile and theme/locale controls.
- ⬜ Service pages and wizard.
- ⬜ Onboarding tour, project stack templates.
- ⬜ Notifications UI.

## Administration

- ✅ Admin login gate and overview counters.
- ⬜ Customer/workspace management.
- ⬜ Infrastructure/templates/allocations/plans/finance/audit screens.

## Platform engineering

- ✅ Monorepo, API foundation, Prisma schema/migration, health, OpenAPI, structured errors, tests.
- ✅ Docker Compose for PostgreSQL/Redis.
- ✅ CI workflow.
- 🟡 Go agent/CLI scaffolds (buildable, contracts only, not connected).
