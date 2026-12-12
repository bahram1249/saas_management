# Phase 07 - Persistent Storage, Files and Configuration

Status: IN_PROGRESS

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
- [x] TASK-07-006 Scoped env vars and secret encryption
- [x] TASK-07-007 .env import, bulk editing and masking
- [x] TASK-07-008 Config revisions and apply/restart
- [ ] TASK-07-009 Service references and connection strings
- [ ] TASK-07-010 Storage UI and confirmation flows — ENV UI completed; storage UI placeholder until quota backend API
- [ ] TASK-07-011 Quota/protection/secret tests — env encryption/precedence/apply tests pass; quota/protection blocked on Linux host

Task progress: 4/11 completed.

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

- Encrypted scoped variables implemented and verified: project/environment/service scopes, precedence (service wins), AES-256-GCM at rest, masked secrets, .env import, update/delete, tenant scope denial.
- Apply-changes flow verified with real Docker: changing a service variable increments `configVersion`, `APPLY_CONFIG` is queued, agent fetches decrypted config over authenticated TLS (not stored in operation payload), recreates the container, and `appliedConfigVersion` updates. UI reached the synced state; container env confirmed (`UI_FLAG=enabled`).
- Service detail UI with configuration pending/apply and variable management verified in the browser (3 checks, no console errors). Screenshots `/tmp/abarhost-verify/24-service-detail.png`, `25-service-config-applied.png`.
- API suite: 25 integration tests pass (7 files), including variable encryption/masking/precedence/import/apply.
- Volume quota enforcement not implemented yet: local Docker Desktop filesystem is unsupported, and real quota needs a Linux XFS/loopback host. Storage UI correctly reports unsupported instead of creating unquotaed volumes.

## Known Issues

- Volume quota backend/provisioning and protected-path enforcement are not implemented; service detail storage section is intentionally a placeholder and reports unsupported.
- Service reference variables (`REFERENCE`) are rejected with a stable error until service-reference resolution is implemented.
- Agent-side protected path enforcement will be implemented with the volume/deployment file operations; no deployment overwrite path exists yet.
- Applying config recreates the container; stateful volumes are not yet implemented, so this is only safe for stateless workloads today.
- Real quota verification requires a Linux filesystem with project quotas (or an approved loopback backend); blocked locally (BLK-011).

## Completion Summary

Not complete.
