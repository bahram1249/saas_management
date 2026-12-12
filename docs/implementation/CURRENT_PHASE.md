# Current Phase

Status: IN_PROGRESS
Phase: 07 — Persistent Storage, Files and Configuration
Activated: 2026-12-12

## Completed before this phase

Phases 00–05 complete and verified (see PROGRESS.md): documentation, design system/portal, foundation, SaaS core, secure multi-server agent/operations, and real container lifecycle with enforced limits, reconciliation and custom-container UI.

## Objective

Make service data and protected configuration independent of container/deployment lifecycle: quota-enforced volumes, protected paths, scoped environment variables with secret encryption, and controlled apply/restart. Phase 06 (marketplace) depends on this phase for stateful templates.

## Active work

Environment variables are complete and verified (encryption, scopes/precedence, import, apply/restart, UI). Remaining: volume model/provisioning, real quota enforcement, protected-path enforcement and storage UI. Blocked on a Linux host with a verifiable quota backend for final acceptance.

## Files of interest

- `apps/api/prisma/schema.prisma` (`Volume`, `EnvironmentVariable`, `Service`)
- `apps/api/src/volumes/*` and `apps/api/src/environment-variables/*` (to create)
- `apps/agent/internal/docker` (volume create/remove, mount policy)
- `apps/customer-web` service storage/environment UI
- `docs/architecture/STORAGE.md`, `SECURITY.md`, Phase 07 file

## Constraints / decisions

- Docker named volumes alone do not enforce quotas; verify filesystem quota support and block provisioning if unavailable.
- Volumes have an independent lifecycle; service deletion must not silently delete data.
- Protected paths require agent-side enforcement, not only ignore patterns.
- Secrets are AES-256-GCM encrypted at rest and masked in every response/log.
- Per-tenant private registry credentials are deferred here from Phase 05 and must use the same encrypted secret path.
- Public untrusted workloads remain disabled until Phase 17 isolation verification.

## Exit criteria

Phase 07 acceptance in `docs/implementation/phases/PHASE_07_STORAGE_CONFIGURATION.md`: data survives container replacement, protected files cannot be overwritten, storage limits verified, env changes applied, secrets protected, volume deletion explicitly authorized.
