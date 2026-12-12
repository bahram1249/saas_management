# Phase 05 - Container Lifecycle Engine

Status: COMPLETED

## Objective

Provision and control real containers through the agent with enforced isolation.

## Dependencies

Phase 04.

## Scope

Create/start/stop/restart/recreate/delete, image pull/public-private registry, digest tracking, resource limits, health/crash/OOM detection, port config, reconciliation, unsafe-config rejection.

## Architectural Considerations

Single runtime state machine; deployment/billing states separate; hardened container policy; no Docker socket/host namespaces; idempotent commands.

## Implementation Tasks

- [x] TASK-05-001 Agent Docker client and image pull
- [x] TASK-05-002 Container create/replace with limits and labels
- [x] TASK-05-003 Start/stop/restart/delete operations
- [x] TASK-05-004 Health checks and crash/OOM detection
- [ ] TASK-05-005 Registry credentials and digest tracking — DEFERRED per-tenant registry credentials to Phase 07 (secret storage); public pulls, digest tracking and server-level Docker auth are implemented.
- [x] TASK-05-006 Unsafe configuration validation in agent
- [x] TASK-05-007 Runtime status reconciliation
- [x] TASK-05-008 Service API and customer controls
- [x] TASK-05-009 Operation UI states
- [x] TASK-05-010 Security/integration tests with real Docker

Task progress: 9/10 completed (TASK-05-005 registry credential scope deferred to Phase 07).

## UI/UX Requirements

Service detail runtime header, status, resource limits, quick actions with confirmation.

## Security Requirements

No privileged/host access; seccomp/no-new-privileges/drop caps; pids/CPU/memory limits; no cross-tenant labels; public workloads remain gated.

## Acceptance Criteria

- Real containers controlled via agent.
- Cross-tenant control denied.
- Limits enforced.
- Actionable errors and reconnection reconciliation.
- Unsafe configs rejected.

## Required Tests

Integration with disposable Docker; policy unit tests; API authorization tests.

## Verification Results

- Real Docker lifecycle verified locally through the Go agent and API: pull, create, start, stop, restart, delete; `docker ps`/inspect confirmed actual state changes.
- Enforced limits verified by Docker inspect: Memory=134217728, NanoCpus=250000000, PidsLimit=512, CapDrop=[ALL], non-root user for nginx-unprivileged; no host mounts, privileged mode, host network, or Docker socket.
- Image digest stored on the Service after successful pull (`nginxinc/nginx-unprivileged@sha256:...`).
- Service API: nested workspace/project/environment routes; DEVELOPER+ mutation; viewer denied; cross-tenant list/detail denied; invalid image rejected; concurrent operation rejected (`OPERATION_IN_PROGRESS`).
- Capacity reservation is atomic on the server; over-capacity returns `NO_CAPACITY`; deletion releases capacity. Project/environment counts exclude soft-deleted services and explicit project deletion cleans them up.
- Agent failure reporting marks the service FAILED with `lastError`; operation result remains idempotent.
- Heartbeat reconciliation updates runtime state from actual container state (running/exited/OOM/crash loop) and agent restart with the same credential recovered state.
- Browser verification (5 checks) passed through the customer UI: create custom container, provisioning → running, stop, start, delete; no console errors. Screenshots: `/tmp/abarhost-verify/21-service-provisioning.png`, `22-service-running.png`.
- API suite: 23 integration tests across 6 files. Go: policy/state/docker/config/client tests pass.
- Final health check: API ok, database up.

## Known Issues

- Per-tenant private registry credentials are not implemented; public registries and hosts pre-configured with Docker daemon credentials work. Encrypted per-service registry credentials are deferred to Phase 07 (secret storage) / Phase 09.
- Active HTTP health checks (`healthPath`) are stored but not executed by the platform; Docker image health status, exit codes, OOM and crash-loop detection are ingested. Platform health probing arrives with observability (Phase 10).
- Full service detail tabs and marketplace creation wizard are Phase 06; this phase exposes service cards/actions on the project page.
- Deployment-based replacement/rollback (immutable releases) is Phase 09; current create is idempotent for a stable container name.
- Agent must run as a single process per server; server-side does not prevent two processes from sharing the same credential. Installer/systemd enforcement is Phase 17.
- Linux host/Docker verification is local macOS Docker Desktop; production Linux verification remains a Phase 17 gate (BLK-010).

## Completion Summary

Phase 05 core is complete and verified with real containers, enforced hardening limits, image digest tracking, durable operations, capacity reservation/release, failure handling and heartbeat reconciliation. Marketplace UX, full service detail pages and private-registry secret management are scheduled in Phases 06/07.
