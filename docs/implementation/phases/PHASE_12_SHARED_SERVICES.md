# Phase 12 - Shared Managed Services

Status: NOT_STARTED

## Objective

Sell isolated allocations on platform-operated shared instances safely.

## Dependencies

Phases 03/06/11.

## Scope

Shared SQL Server and object storage allocations, isolated credentials/databases/buckets, quotas, monitoring, suspend, per-allocation backup/restore, migrate to dedicated, cost allocation.

## Architectural Considerations

Never expose sa/instance admin; do not fake per-database CPU/RAM limits; isolate Redis logical DBs only if validated; stable customer pricing.

## Implementation Tasks

- [ ] TASK-12-001 Managed instance model and admin lifecycle
- [ ] TASK-12-002 SQL Server database/login provisioning
- [ ] TASK-12-003 Allocation quotas, suspension and capacity
- [ ] TASK-12-004 Shared object storage buckets/credentials
- [ ] TASK-12-005 Allocation backup/restore
- [ ] TASK-12-006 Migration to dedicated service
- [ ] TASK-12-007 Internal cost allocation and profitability
- [ ] TASK-12-008 Customer pricing independent from cost changes
- [ ] TASK-12-009 Admin/customer allocation UI
- [ ] TASK-12-010 Isolation and provisioning tests

Task progress: 0/10 completed.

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

Not started.

## Known Issues

None recorded.

## Completion Summary

Not complete.
