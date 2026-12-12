# Requirements Inventory

Stable IDs. Status values: `PLANNED`, `IMPLEMENTED`, `VERIFIED`, `BLOCKED`, `DEFERRED`. Only `VERIFIED` counts as done. This file is the requirement source of truth; phase files reference these IDs.

Priority: P0 mandatory, P1 expansion, P2 advanced.

## Accounts & tenancy

| ID | Priority | Requirement | Phase | Status |
| --- | --- | --- | --- | --- |
| AUTH-001 | P0 | Email/password registration with strong password policy | 03 | IMPLEMENTED |
| AUTH-002 | P0 | Login/logout with revocable server-side sessions | 03 | IMPLEMENTED |
| AUTH-003 | P0 | Password reset via single-use expiring token (dev mail adapter) | 03 | IMPLEMENTED |
| AUTH-004 | P0 | Optional TOTP two-factor authentication | 03/16 | PLANNED |
| TEN-001 | P0 | Multiple workspaces per user with switching | 03 | IMPLEMENTED |
| TEN-002 | P0 | Workspace membership roles OWNER/ADMIN/DEVELOPER/VIEWER enforced server-side | 03 | IMPLEMENTED |
| TEN-003 | P0 | Invitations with role and single-use acceptance | 03 | IMPLEMENTED |
| TEN-004 | P0 | Cross-tenant access denied by default; integration tests | 03 | IMPLEMENTED |
| TEN-005 | P0 | Audit events for sensitive actions | 03 | IMPLEMENTED |
| TEN-006 | P0 | API tokens scoped to workspace with expiry/revocation | 03 | IMPLEMENTED |
| PROJ-001 | P0 | Projects and environments per workspace | 03 | IMPLEMENTED |
| PROJ-002 | P0 | Project/environment deletion safeguards | 03 | IMPLEMENTED |

## Infrastructure & workloads

| ID | Priority | Requirement | Phase | Status |
| --- | --- | --- | --- | --- |
| INF-001 | P0 | Multi-server registry, labels, roles, capacity | 04 | PLANNED |
| INF-002 | P0 | Agent enrollment, per-agent identity, heartbeat, rotation | 04 | PLANNED |
| INF-003 | P0 | Durable operations with idempotency, retries, audit | 04 | PLANNED |
| INF-004 | P0 | Placement honoring capacity and disconnected servers | 04 | PLANNED |
| INF-005 | P0 | Desired-state reconciliation after reconnect | 04 | PLANNED |
| SVC-001 | P0 | Container create/start/stop/restart/delete via agent | 05 | VERIFIED |
| SVC-002 | P0 | CPU/RAM/pids limits and health checks enforced | 05 | IMPLEMENTED (limits verified; platform HTTP probes in Phase 10) |
| SVC-003 | P0 | Unsafe container configs rejected | 05 | VERIFIED |
| TPL-001 | P0 | Versioned service templates (SQL Server, PostgreSQL, Redis, MinIO, Node, NestJS, Next.js, Docker image/file) | 06 | PLANNED |
| TPL-002 | P0 | Admin-managed template configuration and availability | 06 | PLANNED |
| TPL-003 | P0 | Node.js build/runtime separation and package manager selection | 06/09 | PLANNED |
| STO-001 | P0 | Persistent volumes independent of container lifecycle | 07 | PLANNED |
| STO-002 | P0 | Enforced storage quotas (not Docker volume labels) | 07 | PLANNED |
| STO-003 | P0 | Protected paths/.hostingignore enforced server-side | 07 | PLANNED |
| STO-004 | P0 | Scoped env vars (project/env/service), secret encryption, apply/restart | 07 | PLANNED |

## Networking, deploy, observability

| ID | Priority | Requirement | Phase | Status |
| --- | --- | --- | --- | --- |
| NET-001 | P0 | Isolated project networks, internal DNS | 08 | PLANNED |
| NET-002 | P0 | Custom domain verification and unique routing ownership | 08 | PLANNED |
| NET-003 | P0 | Platform subdomains with non-predictable identifiers | 08 | PLANNED |
| NET-004 | P0 | Traefik route lifecycle, WebSocket support | 08 | PLANNED |
| NET-005 | P0 | ACME issuance/renewal plus validated custom certificates | 08 | PLANNED |
| DEP-001 | P0 | Immutable versioned deployments, queues, logs, history | 09 | PLANNED |
| DEP-002 | P0 | Rollback to retained successful artifact | 09 | PLANNED |
| DEP-003 | P0 | Failed build never replaces active release | 09 | PLANNED |
| DEP-004 | P0 | Source upload validation, archive traversal protection | 09 | PLANNED |
| CLI-001 | P0 | Go CLI: login/link/deploy/logs/status/rollback, JSON output, CI tokens | 09 | PLANNED |
| OBS-001 | P0 | Tenant-scoped app/build/deploy logs, retention | 10 | PLANNED |
| OBS-002 | P0 | Authorized web terminal, idle expiry, audit | 10 | PLANNED |
| OBS-003 | P0 | CPU/RAM/disk/network metrics from real workloads | 10 | PLANNED |
| OBS-004 | P0 | In-app notifications with dedup/rate limit | 10 | PLANNED |
| BKP-001 | P0 | Scheduled/manual encrypted backups, retention | 11 | PLANNED |
| BKP-002 | P0 | Verified restore, cross-tenant denial | 11 | PLANNED |
| SHM-001 | P0 | Shared SQL Server instance + isolated DB allocations | 12 | PLANNED |
| SHM-002 | P0 | Shared object storage buckets, quotas, credentials | 12 | PLANNED |
| SHM-003 | P0 | Shared cost allocation and stable customer pricing | 12 | PLANNED |

## Commerce & administration

| ID | Priority | Requirement | Phase | Status |
| --- | --- | --- | --- | --- |
| BIL-001 | P0 | Resource plans with real entitlement enforcement | 13 | PLANNED |
| BIL-002 | P0 | Predictable pricing, monthly/annual, integer money, IRR/toman clarity | 13 | PLANNED |
| BIL-003 | P0 | Wallet, immutable transactions, invoices, manual payments | 13 | PLANNED |
| BIL-004 | P0 | Idempotent gateway callbacks, renewal, grace/financial suspension | 13 | PLANNED |
| ADM-001 | P0 | Admin portal for customers, infra, templates, allocations, plans, finance, audit | 14 | PLANNED |
| ADM-002 | P0 | Admin roles and audited support actions | 14 | PLANNED |
| UX-001 | P0 | Complete onboarding and polished critical journeys | 15 | PLANNED |
| UX-002 | P0 | Project stack templates with recoverable provisioning | 15 | PLANNED |
| ADV-001 | P1 | Managed PowerDNS, Git integration, Compose subset, blue/green, support, status page | 16 | PLANNED |
| ADV-002 | P2 | Metered billing, autoscaling, HA, migration, DR automation | 16 | PLANNED |
| OPS-001 | P0 | Production readiness verification, security/load/recovery tests, ops docs | 17 | PLANNED |
| AUD-001 | P0 | Final audit of all requirements with honest readiness assessment | 18 | PLANNED |

## Cross-cutting

| ID | Priority | Requirement | Phase | Status |
| --- | --- | --- | --- | --- |
| UI-001 | P0 | Persian-first RTL design system, dark/light, responsive, accessible | 01 | IMPLEMENTED |
| UI-002 | P0 | English locale through same localization architecture | 01 | IMPLEMENTED |
| SEC-001 | P0 | Tenant authorization, encrypted secrets, no secret exposure | 03+ | PARTIAL |
| SEC-002 | P0 | Container isolation policy and verification | 05/17 | PLANNED |
| SEC-003 | P0 | CSRF, rate limiting, secure headers, audit | 03 | IMPLEMENTED |
| DOC-001 | P0 | Docs and progress trackers synchronized | 00+ | ONGOING |

## Requirement → phase coverage

Every requirement above maps to a phase. If a phase is deferred, the corresponding requirements are not considered delivered and must remain `PLANNED/BLOCKED` in the final audit.
