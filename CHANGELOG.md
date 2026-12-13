# Changelog

All notable changes to AbarHost. Format follows Keep a Changelog; versions follow the implementation milestones, not production releases yet.

## [Unreleased]

### Completed
- Phase 07 storage/configuration: XFS/loopback quota, resize, persistence, encrypted scoped env, apply/restart, references, connection profiles, file browser and protected-path enforcement.
- Guided volume file browser: directory navigation, text read/edit/save, 1 MiB upload, delete confirmation, operation polling and error states; verified against the real PostgreSQL volume.
- Volume file-operation backend: safe path/symlink resolution, list/read/write/delete, 1 MiB bounds, `.hostingignore` protection, base64 transfer and tenant-scoped operation results. UI file browser remains.
- Per-environment private Docker networks with idempotent agent creation and container DNS; verified cross-service hostname resolution on the Linux VM.
- Service reference variables with recursive resolution, cycle detection and tenant validation; masked PostgreSQL/S3 connection profiles that never return secret values.
- Stateful template provisioning: generated encrypted credentials shown once, XFS volume creation before container start, volume-ready operation gating, template startup commands, and non-root volume ownership handoff. Verified with a real PostgreSQL container and `psql` query on the Linux VM.
- Agent Docker API v1.44 support and local-image reuse for offline/prefetched workloads.
- Local ACME simulator profile (`infra:acme`) with Pebble + lego issuance E2E; certificate issuer/SAN/expiry verified. Challenge validation is bypassed and product/Traefik wiring remains.
- Local backup object-storage profile (`infra:backup`) and `test:e2e:backup-storage`: real MinIO put/get/checksum/delete cycle. Product backup engine remains pending.
- Local payment simulator: signed/expiring callbacks, exactly-once wallet credit, failed/cancelled-free settlement, billing summary and a customer wallet/top-up UI with browser E2E. Not a production gateway.
- Cross-cutting security suite (`pnpm test:e2e:security`): API/agent tests, security headers, CORS origin boundary, CSRF, unauthenticated 401 boundaries and metrics PII scan.
- Prometheus control-plane metrics endpoint (`/api/metrics`, feature-gated, optional scrape token), bounded HTTP labels, local Prometheus scrape profile (`pnpm infra:observability`) and observability E2E.
- Guided domain ownership UI in service detail: claim creation, copyable TXT record, verification, status and admin-only deletion, with browser E2E.
- Phase 08 domain ownership slice: workspace-scoped domain claims, global uniqueness/platform-domain reservation, real DNS TXT verification through a configurable resolver, idempotent verify, admin-only deletion, audit events, local CoreDNS profile (`pnpm infra:dns`) and `test:e2e:domains`.
- Email verification: hashed single-use tokens (24 h), Persian/English RTL emails through Mailpit/SMTP, public verify endpoint, authenticated resend, unverified dashboard banner, `/verify-email` page, audit events, and API/Mailpit/browser E2E coverage.
- Offline-first Lima provisioning with verified local Ubuntu arm64 images (`LIMA_IMAGE_PATH`), checksum/format/architecture validation, opt-in remote fallback, resumable `cache:fetch lima-image`, external `LIMA_HOME` support, and a reusable APT/ARM64-image/pnpm artifact cache with doctor reporting.
- Build-time offline support: `ABARHOST_OFFLINE=1 infra:setup`, cached APT installs with `--no-download --no-upgrade`, rootful Docker 29.1.3 and BuildKit buildx 0.30.1 in the VM.
- Optional `hosting-builder` VM using the same verified image, plus `infra:builder:start/stop/status/logs`; offline BuildKit `FROM scratch` build verified.
- Volume resize API/UI, disk-reservation release on failed creation, real XFS resize test, and VM-restart persistence E2E (`test:e2e:storage:persistence`).
- ADR-0013 and `docs/development/OFFLINE_ARTIFACTS.md` documenting the offline dependency matrix and trust model.
- macOS-first local infrastructure: Lima runtime VM scripts, XFS project-quota backend and privileged storage tests, infra doctor/status/setup/reset commands, Mailpit profile, Mailpit-backed password-reset/invitation email with Persian RTL templates, `runAsUser` support for non-root templates, and a real Redis marketplace verification.
- Phase 06 stateless marketplace: versioned templates, admin template APIs, seeded Redis/Nginx/PostgreSQL/Node/SQL Server/MinIO definitions, marketplace dialog with version/resources review, template-based service creation, licensing/deployment/storage gates, and browser verification with a real Redis container.

- Phase 07 (in progress): scoped environment variables (project/environment/service), AES-256-GCM encryption, secret masking, .env import, config versioning, apply-changes operation that recreates the container with decrypted config fetched securely by the owning agent, service detail UI with configuration/apply/env management, and integration + browser tests. Volume quota enforcement is now verified on the Linux XFS VM; loopback-ext4 remains container-verified.

- Phase 05 container lifecycle: agent Docker Engine client, policy validation, public image pull + digest tracking, hardened create/start/stop/restart/delete, service API with tenant guards, atomic capacity reservation/release, heartbeat reconciliation (running/exited/OOM/crash-loop), operation result hooks, image digest, custom-container UI with status/actions, failure reporting, project/environment soft-delete count fixes, environment cascade cleanup, and real Docker integration tests.

- Phase 04 infrastructure foundation: admin server registry, roles/labels/capacity/maintenance, one-time hashed enrollment tokens, per-agent hashed credentials, protocol version check, heartbeat/capability discovery, stale-server offline detection, PostgreSQL nonce replay protection, durable `AGENT_PROBE` operations with idempotent results, timeout retry/failure sweeper, placement eligibility service/API, Go agent enroll/heartbeat/poll/result loop, admin servers/enrollment/probe/operations UI.
- Structured JSON API logging, request correlation, BullMQ worker cleanup/timeout job, CI workflow, shared UI table/tabs/stepper/log/sparkline/toast components.

- Phase 00 documentation system: operating manual, product requirements, architecture, ADRs, design, API/ops/testing docs, implementation trackers and phase plans.
- Monorepo foundation: pnpm workspaces, Docker Compose dev services, env validation, shared localization/UI/contracts/API-client packages.
- NestJS API foundation: Prisma schema/migration, structured errors, health endpoints, OpenAPI, session authentication, workspaces, projects, environments, members and invitations, API tokens, audit events, tenant guards.
- Customer portal foundation: Persian-first RTL design system, authentication pages, dashboard, workspace/project/environment management.
- Admin portal foundation: admin authentication gate and overview.
- Go agent and CLI scaffolds with enrollment/command contracts.
