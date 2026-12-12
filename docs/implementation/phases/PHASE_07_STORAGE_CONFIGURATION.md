# Phase 07 - Persistent Storage, Files and Configuration

Status: NOT_STARTED

## Objective

Make data and protected configuration independent of containers and deployments.

## Dependencies

Phase 05.

## Scope

Volumes with quotas, attach/mount/read-only, expansion, unused detection, protected paths, uploads/downloads, env var scopes, secret encryption, import/bulk edit, apply/restart, references.

## Architectural Considerations

Docker volume labels are not quota enforcement; use filesystem quotas/loopback where needed; agent-side path protection; deployment never overwrites protected data.

## Implementation Tasks

- [ ] TASK-07-001 Volume model, provisioning and attach/detach
- [ ] TASK-07-002 Filesystem quota enforcement and usage reporting
- [ ] TASK-07-003 Expansion and deletion safety
- [ ] TASK-07-004 Protected paths and .hostingignore enforcement
- [ ] TASK-07-005 File browser/upload/download with path safety
- [ ] TASK-07-006 Scoped env vars and secret encryption
- [ ] TASK-07-007 .env import, bulk editing and masking
- [ ] TASK-07-008 Config revisions and apply/restart
- [ ] TASK-07-009 Service references and connection strings
- [ ] TASK-07-010 Storage UI and confirmation flows
- [ ] TASK-07-011 Quota/protection/secret tests

Task progress: 0/11 completed.

## UI/UX Requirements

Storage and environment tabs with plain Apply Changes; protected paths clearly explained; destructive volume actions confirmed.

## Security Requirements

AES-256-GCM for secrets; masked responses; traversal/symlink/archive checks; server-side protection.

## Acceptance Criteria

- Data survives container replacement.
- Protected files cannot be overwritten.
- Storage limits verified.
- Env changes applied to workloads.
- Secrets protected; volume deletion explicitly authorized.

## Required Tests

Quota tests on real filesystem; archive traversal; env apply integration; UI states.

## Verification Results

Not started.

## Known Issues

None recorded.

## Completion Summary

Not complete.
