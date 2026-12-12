# Storage

## Principles

Customer data is independent of container, deployment and service lifecycle. Deleting a container/redeploying never deletes volumes. Deletion is explicit, confirmed and audited.

## Volumes

- Platform-managed named volumes on a server, labeled with workspace/service/volume ids.
- Mounted only at declared absolute container paths; host bind mounts outside managed roots are rejected.
- Multiple volumes per service; read-only support.
- Attached to one service at a time (single writer); stateful services must not run two instances against the same writable volume.
- Survive container recreation and redeployments.

## Quota enforcement

Docker named volumes alone do not enforce quotas. Initial implementation strategy (subject to verification in Phase 07):

- Per-volume directory on a dedicated filesystem (XFS project quotas or ext4+project quotas), or a loopback/ext4 image sized to the quota where project quotas are unavailable.
- Agent reports used bytes; control plane tracks reserved size and alerts at thresholds.
- Expansion is online where the filesystem supports it; otherwise a documented resize operation with maintenance.
- If quota enforcement cannot be verified on a target host, storage provisioning must be blocked rather than silently unquotaed.

## Storage classes

1. **Immutable deployment artifacts** — registry images/artifact archives, content-addressed, cleanup by retention.
2. **Persistent runtime data** — volumes described above.
3. **Platform-managed configuration** — env vars/secrets, mounted generated files; not customer-editable in place.
4. **Backups** — encrypted, compressed objects in independent S3-compatible storage, checksum-verified.

## Protected paths

`.env`, `.env.*`, `uploads/`, `storage/`, `data/`, `backups/`, plus service-specific paths. Ignore files help UX, but the deployment engine and agent independently refuse to overwrite protected paths and never delete unexpected files.

## File operations

Authorized upload/download and controlled configuration editing go through the API, with path normalization, traversal/symlink escape prevention, size limits, content-type checks and audit. No raw filesystem browsing outside the service root.

## Backups

See `docs/architecture/BILLING.md`? No — backup strategy lives in Phase 11 docs and operations guides. Database-native logical/physical backups preferred over copying live files; object storage uses native versioning/export; app volumes use consistent snapshots. Backups are encrypted and restore-tested.

## Failure domains

Volumes live with the workload server; backups live in independent object storage. Losing a server must not lose backups. Capacity monitoring prevents silent exhaustion.
