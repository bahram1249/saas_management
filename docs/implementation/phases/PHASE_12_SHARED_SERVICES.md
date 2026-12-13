# Phase 12 - Shared Managed Services

Status: IN_PROGRESS

## Objective

Sell isolated allocations on platform-operated shared instances safely.

## Dependencies

Phases 03/06/11.

## Scope

Shared SQL Server and object storage allocations, isolated credentials/databases/buckets, quotas, monitoring, suspend, per-allocation backup/restore, migrate to dedicated, cost allocation.

## Architectural Considerations

Never expose sa/instance admin; do not fake per-database CPU/RAM limits; isolate Redis logical DBs only if validated; stable customer pricing.

## Implementation Tasks

- [x] TASK-12-001 Managed instance model and admin lifecycle
- [ ] TASK-12-002 SQL Server database/login provisioning
- [x] TASK-12-003 Allocation quotas, suspension and capacity
- [ ] TASK-12-004 Shared object storage buckets/credentials
- [x] TASK-12-005 Allocation backup/restore
- [ ] TASK-12-006 Migration to dedicated service
- [x] TASK-12-007 Internal cost allocation and profitability
- [x] TASK-12-008 Customer pricing independent from cost changes
- [ ] TASK-12-009 Admin/customer allocation UI
- [x] TASK-12-010 Isolation and provisioning tests

Task progress: 6/10 completed.

## UI/UX Requirements

Allocation cards, connection details, quota/usage, suspend state; admin capacity/profitability.

## Security Requirements

Per-tenant credentials, restricted database permissions, no admin access, encrypted secrets.

## Acceptance Criteria

- Multiple customers secure on one instance.
- Isolated credentials/data.
- Capacity/profitability visible.
- Suspension safe; backup/restore at allocation level.
- Customer prices stable.

## Required Tests

Two-tenant SQL Server isolation; credential scope; suspend/restore.

## Verification Results

- Managed instance lifecycle and admin APIs: create/list/status/delete, capacity accounting, secret encryption, per-allocation price snapshots and revenue/profit summary.
- Real PostgreSQL allocations: separate database + login per tenant, `REVOKE ALL ... FROM PUBLIC`, connection credentials shown once; two-tenant isolation verified (tenant B cannot read tenant A tables).
- Quotas/suspension: conditional capacity reservation, `ALTER DATABASE ... ALLOW_CONNECTIONS`, backend termination on suspend, resume, deletion drops database/role and releases capacity. API tests pass.
- Allocation backup/restore: `pg_dump` → gzip → AES-256-GCM → MinIO; restore verifies checksum, decrypts and runs `psql`. Real drill restored `before-backup` after mutation.
- Migration to dedicated: creates a dedicated PostgreSQL service with cloned env/volume and a `BackupRestore` pending record that reuses the backup pipeline (implementation present; end-to-end not drilled).
- Cost/profit: instance monthly cost, allocation prices, revenue/profit and utilization exposed to admins.
- Customer managed-services page lists allocations, connection metadata and backup action; admin plans page exists.
- Tests: API suite 78 tests (1 skipped); managed spec covers PostgreSQL isolation, suspension, backup/restore, deletion and cost.

## Blockers

- TASK-12-002 SQL Server: no ARM64 SQL Server runtime/license in the local environment; adapter not verified. Requires an AMD64 SQL Server host and license.
- TASK-12-004 object storage allocations: the packaged MinIO community fork rejects the admin v3 user/policy API (HTTP 426), so per-allocation credentials cannot be provisioned locally. The MinIO admin client and bucket/user/policy flow are implemented; a compatible MinIO release is required.
- TASK-12-006 migration is implemented but not end-to-end drilled.
- TASK-12-009 admin allocation management UI is not complete (customer view and plans page only).

## Known Issues

None recorded.

## Completion Summary

Not complete.
