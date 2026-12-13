# Phase 11 - Backup and Restore

Status: COMPLETED

## Objective

Protect customer data with verified, encrypted, restorable backups.

## Dependencies

Phases 07/09.

## Scope

Schedules/retention/manual backups, progress, download, restore/restore-new, encryption/compression/checksum, independent storage, cleanup, notifications, cost, platform backups, service-specific strategies.

## Architectural Considerations

No live file copy as universal strategy; database-native backups; restore tests; retention budget; failure domain separation.

## Implementation Tasks

- [x] TASK-11-001 Backup policy/model and scheduling
- [x] TASK-11-002 Service-specific backup adapters
- [x] TASK-11-003 Encrypted/compressed independent storage
- [x] TASK-11-004 Integrity validation and restore pipeline
- [x] TASK-11-005 Retention cleanup and capacity accounting
- [x] TASK-11-006 Backup UI and notifications
- [x] TASK-11-007 Backup cost calculation
- [x] TASK-11-008 Restore to new service
- [x] TASK-11-009 Restore drills and cross-tenant tests

Task progress: 9/9 completed.

## UI/UX Requirements

Backup schedule, history, size/status, restore wizard with clear data-impact warnings.

## Security Requirements

Encrypted at rest, signed access, tenant-scoped, no secret leakage.

## Acceptance Criteria

- Scheduled backups run.
- Retention configurable.
- Independent storage verified.
- Restore recovers verified data.
- Cross-tenant access denied; no silent storage exhaustion.

## Required Tests

Real DB/volume backup+restore drills; integrity; retention.

## Verification Results

- Local backup object storage verified: MinIO starts under the `backup` profile, and `pnpm test:e2e:backup-storage` wrote a 2 MiB object, read it back with a matching SHA-256, deleted it and removed the bucket.
- Backup engine: `Backup`, `BackupPolicy` and `BackupRestore` models; manual `CREATE_BACKUP`/`RESTORE_BACKUP` operations; PostgreSQL logical dumps (`pg_dump --clean --if-exists`) and volume archives (tar.gz); AES-256-GCM encryption with the per-backup key encrypted by `APP_ENCRYPTION_KEY`; SHA-256 ciphertext checksums; presigned MinIO upload/download URLs.
- Real PostgreSQL drill: created `backup_drill(1,'before-backup')`, backed up to MinIO, mutated the row to `mutated-after-backup`, restored the backup through the agent and verified the row returned to `before-backup`.
- Real volume drill: backed up a 64 MB XFS volume for a Redis service, changed `backup-drill.txt`, restored the archive and verified `volume-before-backup` was recovered.
- Real restore-to-new drill: restored the PostgreSQL backup into a newly created `Real PostgreSQL restore 2026-12-13` service (new container + volume); `psql` returned the backed-up row. Fixed a real volume-name collision (`data` per workspace) exposed by cloning.
- Scheduling: per-service policy (`enabled`, interval hours, retention days, max copies), due-policy evaluation through the worker/internal token endpoint, next-run timestamps and audit. Worker runs due policies and processes pending restores hourly.
- Retention/capacity: max-copy and age retention marks old backups DELETED and deletes MinIO objects; list summary reports total stored bytes and monthly IRR cost; API test covers 1 GiB = 500,000 IRR at the configured rate.
- UI: backup list/status/size/storage/cost, create backup, restore confirmation, restore-to-new, and policy editor. Browser E2E: create → SUCCEEDED, restore dialog, policy save, no console errors (`/tmp/abarhost-verify/36-backups.png`).
- Tests: API suite 69 tests including cross-tenant denial, restore metadata, policy scheduling, restore-to-new, retention and cost; agent backup archive/encryption/checksum code covered by real drills.

## Known Issues

- Backups are capped at 256 MiB (dump/archive and download); larger production databases need streaming adapters.
- PostgreSQL logical backups are supported; SQL Server native backups belong to Phase 12/13 adapters.
- Volume archives skip symlinks and unsupported file types for path safety.
- Local MinIO runs on the runtime VM with development credentials; off-site/immutable storage and lifecycle policies remain external.
- The encryption key is stored encrypted in the database; losing `APP_ENCRYPTION_KEY` makes backups unrecoverable.
- Restore-to-new clones environment variables (including secrets) into the new service; review secret propagation before production use.

## Completion Summary

Complete: 9/9 tasks. PostgreSQL and volume backups, encryption, checksums, restore, restore-to-new, scheduling, retention, cost, UI and drills are verified.
