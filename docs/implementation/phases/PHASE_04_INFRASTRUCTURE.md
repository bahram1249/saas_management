# Phase 04 - Infrastructure Management and Server Agent

Status: COMPLETED

## Objective

Build the multi-server registry, secure agent enrollment/heartbeat, and durable operation foundation.

## Dependencies

Phases 02–03.

## Scope

Server registry with labels/roles/capacity/maintenance, enrollment tokens, per-agent credentials, heartbeat and capabilities, agent auth, operation model and allowlist, admin UI, tests, docs.

## Architectural Considerations

Outbound agent only; hashed one-time enrollment tokens and agent credentials; replay-resistant timestamps/nonces; operations with idempotency; disconnected servers excluded from placement; control-plane restart safe.

## Implementation Tasks

- [x] TASK-04-001 Infrastructure server model, admin CRUD and capacity fields
- [x] TASK-04-002 One-time hashed enrollment tokens with expiry
- [x] TASK-04-003 Agent enrollment endpoint and credential issuance
- [x] TASK-04-004 Agent authentication guard, revocation and rotation
- [x] TASK-04-005 Heartbeat, capabilities and online/offline status detection
- [x] TASK-04-006 Durable operation service with allowlisted types
- [x] TASK-04-007 Agent operation poll/claim/result with idempotency
- [x] TASK-04-008 Timeout, bounded retry metadata and reconciliation baseline
- [x] TASK-04-009 Capacity-aware placement foundation and maintenance exclusion
- [x] TASK-04-010 Admin infrastructure UI (servers + enrollment)
- [x] TASK-04-011 Integration tests for enrollment/auth/heartbeat/tenant boundaries
- [x] TASK-04-012 Agent install docs and update trackers

Task progress: 12/12 completed.

## UI/UX Requirements

Admin server list/create/detail with online status, capacity, labels, maintenance mode and install command.

## Security Requirements

Enrollment token single-use hashed; agent credential shown once/hashed; bearer agent guard scoped to its server; timestamps/nonces for replay window; no inbound management port; no shell operation.

## Acceptance Criteria

- Multiple servers register securely.
- Capabilities reported correctly.
- Operations tracked independently from HTTP requests.
- Replayed operations do not duplicate resources.
- Disconnected servers excluded from scheduling.
- Existing workloads unaffected by control-plane outage (architectural; verified in later phases).

## Required Tests

API enrollment/heartbeat/auth/role integration tests; agent Go tests; browser admin flow.

## Verification Results

- Admin server registry API created, listed, updated and removed a server; hostname uniqueness enforced.
- One-time enrollment token issued (hashed, 30–60 min TTL), used by a real Go agent binary; reuse rejected with 401.
- Real Go agent enrolled against the local API, stored its credential with 0600 permissions, sent heartbeats every 15s and reported capabilities (arch/OS/CPU/RAM/disk).
- Missing timestamp and replayed nonce rejected (401 / `AGENT_NONCE_REPLAYED`), nonce persisted in PostgreSQL with TTL.
- Admin probe created an `AGENT_PROBE` operation; agent claimed it, returned capabilities, result persisted as SUCCEEDED; duplicate result did not overwrite the terminal state.
- Operation timeout sweep retries RUNNING operations below maxAttempts and fails them at the limit (`OPERATION_TIMEOUT`).
- Placement eligibility excludes offline, maintenance and capacity-exhausted servers; API endpoint tested.
- Revocation immediately invalidated the agent credential and marked the server OFFLINE.
- Stale heartbeat detector marks servers OFFLINE without touching workloads.
- 19 API integration tests pass (5 files), including infrastructure enrollment/heartbeat/probe/revocation/placement/timeout.
- Browser verification 27/27 checks: admin server UI, online agent, probe operation, enrollment dialog, non-admin denial.
- Screenshots: `/tmp/abarhost-verify/19-admin-servers.png`, `20-admin-enrollment.png`.

Environment: local API + real `abarhost-agent` Go binary (darwin/arm64) + PostgreSQL/Redis. Linux production installation verification remains a Phase 17 gate.

## Known Issues

- Workload desired-state reconciliation is intentionally deferred to Phase 05; there are no containers yet, only the operation heartbeat/reconciliation foundation.
- Agent transport is authenticated HTTPS long-poll (15s heartbeat, operation poll), not WSS. The bearer credential + timestamp + stored nonce provide replay resistance; WSS may be introduced if polling load requires it.
- Agent credential rotation is performed by revoke + re-enroll (new one-time token); zero-downtime rotation is not implemented.
- `install-agent.sh` packaging/systemd unit automation is deferred to Phase 17; the enrollment dialog returns the exact command and manual install steps are documented.
- Agent currently executes only `AGENT_PROBE`; container operations arrive in Phase 05.
- Production Linux agent verification (firewall/systemd/clock sync) requires a disposable host (BLK-010).

## Completion Summary

Phase 04 core is complete and verified with a real agent binary, durable operations, replay protection, revocation, timeout/retry, placement eligibility and an admin infrastructure UI. Container operations and workload reconciliation are the first tasks of Phase 05.
