# Server Agent

## Role

Runs on each managed Linux server. Executes explicitly allowed infrastructure operations against local Docker, volumes, routes and certificates. Reports heartbeat and actual state. Never accepts inbound management connections.

## Enrollment (implemented Phase 04)

1. Admin registers a server in Admin → Servers and requests a one-time enrollment token (`agte_...`). Only its SHA-256 hash is stored; TTL is 5–120 minutes (default 60).
2. The dialog returns the exact command: `abarhost-agent enroll --control-plane <url> --token <token> --state-dir <dir>` (or `run` for first enrollment). Control plane must be HTTPS outside localhost.
3. The agent detects CPU/RAM/disk/arch/OS, posts `protocolVersion: 1`, token, hostname and capabilities.
4. Control plane atomically marks the token used, creates/replaces the agent identity (hashed `abha_...` credential returned once), and marks the server ONLINE with reported capacity.
5. Token is single-use; reuse returns 401. Revocation marks the agent credential invalid immediately and the server OFFLINE. Re-enrollment after revocation rotates the credential.

## Communication (implemented Phase 04)

- Agent → control plane outbound HTTPS only; no inbound management port.
- Every authenticated request carries `Authorization: Bearer abha_...`, `x-agent-timestamp` (epoch ms, ±5 min) and a random `x-agent-nonce`. Nonces are stored in PostgreSQL with a 10-minute TTL and a unique `(agentId, nonce)` constraint; replay returns `AGENT_NONCE_REPLAYED`.
- Heartbeat every 15s: agent version, capabilities; updates server capacity/OS/arch and last heartbeat. The API marks servers OFFLINE after 60s without a heartbeat.
- Operations are delivered by authenticated polling: `GET /api/agent/operations/next` atomically claims one PENDING operation for the server (RUNNING, attempts+1), returning type/payload/correlation id. Agents post idempotent structured results.
- Protocol version is required at enrollment (`protocolVersion: 1`); mismatches are rejected with `AGENT_PROTOCOL_MISMATCH`.
- Current transport is HTTPS long-poll, not WSS. This is deliberate to avoid a second protocol until load requires it.

## Allowed operations (allowlist)

Implemented: `AGENT_PROBE`, `CREATE_SERVICE` (pull, hardened create, start, digest), `START_SERVICE`, `STOP_SERVICE`, `RESTART_SERVICE`, `DELETE_SERVICE` (never removes volumes). The agent rejects unknown operation types with `AGENT_UNSUPPORTED_OPERATION`.

Planned: `volume.create/remove/resize`, `route.apply/remove`, `certificate.install/remove`, `backup.create/restore`, `system.reconcile`. Private per-tenant registry credentials are not yet passed to the agent; public registries and hosts pre-authenticated via Docker daemon config work.

No generic shell/exec. The customer terminal is a separate, tightly scoped PTY into a specific container, separately authorized and audited (Phase 10).

## Container policy (implemented Phase 05)

- No `--privileged`, no host network/PID/IPC, no Docker socket mount, no host bind mounts outside managed data roots.
- `CapDrop: ALL`; `SecurityOpt: no-new-privileges`; pids limit; CPU/memory limits. Images must run without added capabilities (verified with unprivileged nginx). Database/template capability requirements will be reviewed in Phase 06.
- No published ports yet; internal port is exposed inside the container network. Traefik routing arrives in Phase 08.
- Read-only root not yet enabled (compatibility review per template); seccomp default profile.
- Only platform-managed labels determine ownership; agents reject operations whose labels/workspace don't match the recorded resource.
- Egress policy and stronger isolation (gVisor/Kata/microVM) evaluated before enabling hostile public workloads.

## State & reconciliation

The agent stores server id, agent id, credential and control-plane URL in `agent-state.json` with directory `0700` and file `0600`. Operation results are idempotent server-side: a repeated result for a terminal operation is ignored and the existing terminal state returned. Timeouts are swept: RUNNING operations below `maxAttempts` return to PENDING, otherwise FAILED with `OPERATION_TIMEOUT`.

Container reconciliation is implemented: heartbeats report managed containers with state/OOM/health/restart count; the API updates runtime status only for services owned by that server. Agent runs heartbeat independently of operation execution so image pulls do not miss heartbeats. If the control plane is unreachable, retries with backoff; existing containers are untouched.

Implemented state: enrollment, heartbeat, capabilities, container lifecycle, reconciliation, revocation, stale-server detection. Agent installer/systemd automation is Phase 17.

## Security limits

The credential file is `0600` in a `0700` directory (verified by Go tests). Agent logs redact secrets; enrollment tokens are never logged. The agent exposes no HTTP management API and makes outbound connections only. Installation/firewall requirements: `docs/operations/SERVER_SETUP.md`.

Known limitations: poll-based command delivery; HTTPS control plane must be reachable from the server; nonce store requires PostgreSQL availability (fail-closed); production Linux verification pending (BLK-010).
