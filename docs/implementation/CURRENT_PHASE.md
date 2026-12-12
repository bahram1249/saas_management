# Current Phase

Status: IN_PROGRESS
Phase: 06 — Persistent Storage, Files and Configuration
Activated: 2026-12-12

## Completed before this phase

Phases 00–05 complete; Phase 07 environment/config, loopback quotas and volumes partially complete and verified where possible.

## Objective

Let customers launch managed service templates without Docker knowledge: versioned definitions, marketplace selection, resources/version review and provisioning through the existing container engine.

## Active work

Stateless template marketplace is verified, including a real Redis template after fixing non-root execution (`runAsUser`). Remaining: sequence volumes before container creation for PostgreSQL/MinIO; generated credentials; startup-command support (MinIO); Node/NestJS/Next.js build integration (Phase 09); admin template UI; final stepper polish. SQL Server stays disabled until licensing is resolved.

Local infrastructure is unblocked: a verified Ubuntu 24.04.5 arm64 image boots through Lima, offline APT/Docker provisioning passes, and real XFS quota/resize plus Docker/VM-restart persistence tests pass. Volume resize API/UI and reservation cleanup on failed creation are implemented. Protected paths, file browser/upload, service references and orphan cleanup remain. The builder VM reuses the same image and passes an offline BuildKit build. Domain ownership verification and its guided UI now pass API, real CoreDNS and browser E2E; email verification passes API, Mailpit and browser E2E. Traefik routing/ACME, workload observability and backups are still not implemented. The payment simulator supports wallet top-ups only; plans, invoices, entitlements and a real gateway remain. Cached images are not a substitute for those features.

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
