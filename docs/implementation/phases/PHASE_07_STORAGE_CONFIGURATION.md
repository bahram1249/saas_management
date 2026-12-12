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

- [x] TASK-07-001 Volume model, provisioning and attach/detach
- [x] TASK-07-002 Filesystem quota enforcement and usage reporting
- [ ] TASK-07-003 Expansion and deletion safety
- [ ] TASK-07-004 Protected paths and .hostingignore enforcement
- [ ] TASK-07-005 File browser/upload/download with path safety
- [x] TASK-07-006 Scoped env vars and secret encryption
- [x] TASK-07-007 .env import, bulk editing and masking
- [x] TASK-07-008 Config revisions and apply/restart
- [ ] TASK-07-009 Service references and connection strings
- [x] TASK-07-010 Storage UI and confirmation flows — ENV UI completed; storage UI placeholder until quota backend API
- [ ] TASK-07-011 Quota/protection/secret tests — env encryption/precedence/apply tests pass; quota/protection blocked on Linux host

Task progress: 6/11 completed (protected-path enforcement deferred to Phase 09; file browser/references/expansion deferred).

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

- Loopback-ext4 quota backend implemented: each volume is a sized ext4 image mounted under `/var/lib/abarhost/volumes/<workspace>/<volume>`; filesystem size is the hard quota. Linux privileged integration test created a 64MB volume, confirmed mount, wrote a small file, and verified an 80MB write fails; removal unmounted and deleted the image.
- Volume API verified with a simulated agent: create reserves disk capacity, queues `CREATE_VOLUME`, result marks READY, agent config exposes the source mount, detach/attach updates config version, delete requires detach and releases disk after `DELETE_VOLUME`.
- Storage quota is gated by agent-reported `quotaBackend`; unsupported servers return `QUOTA_UNSUPPORTED` instead of creating unquotaed storage.
- Volume UI added to the service page for capable servers: create with size/mount path, status, detach, explicit delete confirmation; unsupported servers show a clear warning.
- Environment configuration/apply and service-detail UI verified earlier (25→27 API tests).
- Encrypted scoped variables implemented and verified: project/environment/service scopes, precedence (service wins), AES-256-GCM at rest, masked secrets, .env import, update/delete, tenant scope denial.
- Apply-changes flow verified with real Docker: changing a service variable increments `configVersion`, `APPLY_CONFIG` is queued, agent fetches decrypted config over authenticated TLS (not stored in operation payload), recreates the container, and `appliedConfigVersion` updates. UI reached the synced state; container env confirmed (`UI_FLAG=enabled`).
- Service detail UI with configuration pending/apply and variable management verified in the browser (3 checks, no console errors). Screenshots `/tmp/abarhost-verify/24-service-detail.png`, `25-service-config-applied.png`.
- API suite: 25 integration tests pass (7 files), including variable encryption/masking/precedence/import/apply.
- Volume quota enforcement not implemented yet: local Docker Desktop filesystem is unsupported, and real quota needs a Linux XFS/loopback host. Storage UI correctly reports unsupported instead of creating unquotaed volumes.

## Known Issues

- Full Linux-host end-to-end volume mount into a customer container has not been executed on this macOS Docker Desktop host (loop mount namespace mismatch); the quota backend itself is verified in a privileged Linux container. Production verification remains Phase 17.
- Protected-path enforcement is deferred to Phase 09 because no deployment file-overwrite path exists yet.
- File browser/upload/download, volume expansion and service-reference variables are deferred to Phases 11/15.
- Agent must run as root for loop mounts; deployment docs updated.
- Volume quota backend/provisioning and protected-path enforcement are not implemented; service detail storage section is intentionally a placeholder and reports unsupported.
- Service reference variables (`REFERENCE`) are rejected with a stable error until service-reference resolution is implemented.
- Agent-side protected path enforcement will be implemented with the volume/deployment file operations; no deployment overwrite path exists yet.
- Applying config recreates the container; stateful volumes are not yet implemented, so this is only safe for stateless workloads today.
- Real quota verification requires a Linux filesystem with project quotas (or an approved loopback backend); blocked locally (BLK-011).

## Completion Summary

Not complete.
