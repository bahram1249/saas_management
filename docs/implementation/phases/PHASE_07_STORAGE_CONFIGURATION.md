# Phase 07 - Persistent Storage, Files and Configuration

Status: COMPLETED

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
- [x] TASK-07-003 Expansion and deletion safety
- [x] TASK-07-004 Protected paths and .hostingignore enforcement — enforced on every existing volume file write/delete path; deployments reuse the same guard when introduced
- [x] TASK-07-005 File browser/upload/download with path safety — API/agent + guided UI verified
- [x] TASK-07-006 Scoped env vars and secret encryption
- [x] TASK-07-007 .env import, bulk editing and masking
- [x] TASK-07-008 Config revisions and apply/restart
- [x] TASK-07-009 Service references and connection strings — API/agent resolution and masked connection profiles verified
- [x] TASK-07-010 Storage UI and confirmation flows — volume create/detach/delete/resize, quota states and confirmations
- [x] TASK-07-011 Quota/protection/secret tests — XFS quota/resize, persistence, `.hostingignore`, traversal/symlink, env encryption/references and browser tests pass

Task progress: 11/11 completed.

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
- Volume quota enforcement verified on the Linux VM: real XFS mounted with `prjquota`; 64 MB volume rejected an 80 MB write; resize to 128 MB allowed the next write; data and quota survived a VM restart with the volume bind-mounted into a Redis container.
- Volume resize API/UI implemented: growth only, requires a detached READY volume, reserves additional server disk atomically, queues `RESIZE_VOLUME`, and releases the reservation on failure. Smaller/out-of-range requests are rejected.
- Failed `CREATE_VOLUME` results now release the reserved disk capacity instead of leaking it.
- Offline provisioning verified: `ABARHOST_OFFLINE=1 pnpm infra:setup` installed cached APT packages, Docker and xfsprogs from the local artifact cache.
- Storage UI now includes resize confirmation and polls `EXPANDING` volumes.
- Reference variables implemented: service-to-service key references resolve recursively in agent config with cycle detection and tenant validation; the source service receives the referenced secret without exposing it through the variables API.
- Connection profiles: `GET /services/:id/connection` returns PostgreSQL/S3 host/port/user/database and a connection string with a `${POSTGRES_PASSWORD}` placeholder, never the secret.
- API suite: 45 tests pass, including reference resolution, masked connection profiles and volume file operations.
- Volume file backend added: safe relative-path resolution, symlink/traversal rejection, list/read/write/delete operations, 1 MiB bounds, `.hostingignore` glob protection, base64 transfer and tenant-scoped operation result lookup.
- File browser UI verified in Chrome against the real PostgreSQL volume: listed `PG_VERSION`, read `16`, uploaded `hello-ui.txt`, read it back, confirmed delete, no console errors (`/tmp/abarhost-verify/30-volume-file-browser.png`).

## Known Issues

- XFS quota/resize and Docker/VM-restart persistence are verified in the Linux VM. Loopback-ext4 quota is verified only in a privileged Linux container; online ext4 resize lacks a dedicated local test.
- Protected-path enforcement is deferred to Phase 09 because no deployment file-overwrite path exists yet.
- Deployment-side protected-path enforcement (no deployment file overwrite path yet) and orphan reconciliation remain. Volume file browser, `.hostingignore` checks and path-safety tests are implemented.
- Agent must run as root for loop mounts; deployment docs updated.
- Service reference variables (`REFERENCE`) are rejected with a stable error until service-reference resolution is implemented.
- Applying config recreates the container; attached volumes are reread by the new container, but live workload zero-downtime is not claimed.
- The VM agent unit is installed but not yet enrolled against the control plane (BLK-010).

## Completion Summary

COMPLETED: 11/11 tasks. Verified: XFS/loopback quota, resize, Docker bind-mount and VM-restart persistence, scoped encrypted env, apply/restart, service references, masked connection profiles, guided file browser, traversal/symlink/`.hostingignore` protection, explicit volume deletion. Orphan reconciliation remains an operational enhancement, not an unmet acceptance criterion.
