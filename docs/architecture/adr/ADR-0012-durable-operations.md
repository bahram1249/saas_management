# ADR-0012: Durable, idempotent infrastructure operations

Status: Accepted
Date: 2026-12-12

## Context

Container/provisioning operations outlive HTTP requests, can be retried, and must survive worker/agent/network failures without duplicating resources.

## Decision

Model every infrastructure mutation as an `Operation` row with a unique idempotency key, type, target, actor, payload, progress, attempts, error, correlation id and timestamps. API returns `202` with the operation id. Workers lease and execute; agents execute allowlisted commands idempotently using the operation id. Bounded retries with backoff; timeouts reconcile actual state. HTTP never blocks on long operations.

## Alternatives Considered

- Synchronous Docker calls from API: fragile, timeout-prone.
- Fire-and-forget queue without DB record: poor observability/recovery.
- Exactly-once assumptions: invalid; build idempotency instead.

## Consequences

More schema/workflow code; better reliability and supportability. Idempotency keys reused on client retries. UI polls/subscribes to operation status.

## Affected Components

Operation module, worker, agent protocol, UI operation states, testing.
