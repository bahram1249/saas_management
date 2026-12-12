# Control Plane

## Responsibilities

- Authentication, authorization, tenancy and billing rules.
- CRUD for projects/services/domains/volumes/env vars.
- Scheduling workloads onto eligible servers.
- Creating durable `Operation` records and dispatching commands to agents.
- Tracking progress, timeouts, retries, cancellation and reconciliation.
- Exposing tenant-scoped APIs and admin operations.
- Audit trail and notifications.

## Operation model

Every infrastructure mutation is an `Operation`:

```text
id, workspaceId?, serverId?, actorUserId?, type, status,
targetType, targetId, idempotencyKey UNIQUE, payload,
progress 0..100, attempts, maxAttempts, errorCode/message,
correlationId, createdAt/startedAt/finishedAt
```

Rules:

- HTTP creates the operation and returns `202` with the operation id; it never waits for Docker.
- The same idempotency key returns the existing operation rather than creating a duplicate.
- Workers dispatch pending operations; agents acknowledge and report progress/results.
- Retries are bounded with exponential backoff, only for retry-safe failures.
- Timeouts mark the operation failed and trigger reconciliation.
- All state transitions are persisted; progress is observable via API.

## Agent channel (implemented Phase 04)

Agents connect outbound only over HTTPS. Enrollment uses a one-time hashed token; subsequent requests use a hashed per-agent bearer credential plus timestamp/nonce (nonce persisted in PostgreSQL, replay rejected). Commands are delivered by authenticated polling; the API atomically claims a PENDING operation for the server (RUNNING, attempts+1). Results are structured and idempotent:

```json
{ "status": "SUCCEEDED", "result": {...}, "errorCode": null, "errorMessage": null }
```

Implemented operations: `AGENT_PROBE` and container lifecycle (`CREATE/START/STOP/RESTART/DELETE_SERVICE`). Service creation reserves server capacity atomically; deletion releases it. Heartbeats reconcile actual container state. A timeout sweeper retries RUNNING operations below maxAttempts, then fails with `OPERATION_TIMEOUT`. Servers without a heartbeat for 60s are marked OFFLINE and excluded from placement eligibility. WSS is not used yet; HTTPS polling is sufficient for the current load.

## Reconciliation

Agents periodically report actual container/volume/route state. The control plane compares desired state to actual state and creates repair operations for safe drift. Reconciliation never deletes data-bearing resources without explicit intent.

## Scheduling (initial)

Eligible servers: online, not in maintenance/draining, architecture compatible, enough unreserved CPU/RAM/disk, label/template constraints satisfied. Placement is recorded as a reservation before provisioning; failures release it. Manual placement is available to admins.

## Failure behavior

- API restart: operations remain queued; workers resume.
- Worker crash: lease/timeout causes retry; idempotent agent commands prevent duplicates.
- Agent disconnect: server offline, excluded from placement; workloads keep running; reconnect triggers resync.
- Database outage: API unavailable, running workloads unaffected; operations resume after recovery.
- Redis outage: jobs pause; PostgreSQL remains source of truth for operation state.
