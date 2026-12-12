# Changelog

All notable changes to AbarHost. Format follows Keep a Changelog; versions follow the implementation milestones, not production releases yet.

## [Unreleased]

### Added
- macOS-first local infrastructure: Lima runtime VM scripts, XFS project-quota backend and privileged storage tests, infra doctor/status/setup/reset commands, Mailpit profile, Mailpit-backed password-reset/invitation email with Persian RTL templates, `runAsUser` support for non-root templates, and a real Redis marketplace verification.
- Phase 06 stateless marketplace: versioned templates, admin template APIs, seeded Redis/Nginx/PostgreSQL/Node/SQL Server/MinIO definitions, marketplace dialog with version/resources review, template-based service creation, licensing/deployment/storage gates, and browser verification with a real Redis container.

- Phase 07 (in progress): scoped environment variables (project/environment/service), AES-256-GCM encryption, secret masking, .env import, config versioning, apply-changes operation that recreates the container with decrypted config fetched securely by the owning agent, service detail UI with configuration/apply/env management, and integration + browser tests. Volume quota enforcement remains blocked on a Linux storage host.

- Phase 05 container lifecycle: agent Docker Engine client, policy validation, public image pull + digest tracking, hardened create/start/stop/restart/delete, service API with tenant guards, atomic capacity reservation/release, heartbeat reconciliation (running/exited/OOM/crash-loop), operation result hooks, image digest, custom-container UI with status/actions, failure reporting, project/environment soft-delete count fixes, environment cascade cleanup, and real Docker integration tests.

- Phase 04 infrastructure foundation: admin server registry, roles/labels/capacity/maintenance, one-time hashed enrollment tokens, per-agent hashed credentials, protocol version check, heartbeat/capability discovery, stale-server offline detection, PostgreSQL nonce replay protection, durable `AGENT_PROBE` operations with idempotent results, timeout retry/failure sweeper, placement eligibility service/API, Go agent enroll/heartbeat/poll/result loop, admin servers/enrollment/probe/operations UI.
- Structured JSON API logging, request correlation, BullMQ worker cleanup/timeout job, CI workflow, shared UI table/tabs/stepper/log/sparkline/toast components.

- Phase 00 documentation system: operating manual, product requirements, architecture, ADRs, design, API/ops/testing docs, implementation trackers and phase plans.
- Monorepo foundation: pnpm workspaces, Docker Compose dev services, env validation, shared localization/UI/contracts/API-client packages.
- NestJS API foundation: Prisma schema/migration, structured errors, health endpoints, OpenAPI, session authentication, workspaces, projects, environments, members and invitations, API tokens, audit events, tenant guards.
- Customer portal foundation: Persian-first RTL design system, authentication pages, dashboard, workspace/project/environment management.
- Admin portal foundation: admin authentication gate and overview.
- Go agent and CLI scaffolds with enrollment/command contracts.
