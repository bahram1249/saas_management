# Blockers and External Dependencies

Status updated 2026-12-12. A blocker is not a reason to mark work complete.

| ID | Item | Impact | Status | Unblock / plan |
| --- | --- | --- | --- | --- |
| BLK-001 | Strong workload isolation not selected/verified | Public arbitrary container hosting is unsafe | OPEN | Evaluate gVisor/Kata/microVM/dedicated VMs; verify in Phase 17. Keep `PLATFORM_ALLOW_UNTRUSTED_WORKLOADS=false` and curated images only until then. |
| BLK-002 | Email delivery provider not configured | Password reset/invites cannot be emailed in production | OPEN | Integrate provider adapter + verified templates; currently reset link is dev-only and invite links are shown once to the admitting admin. Must be resolved before public launch (Phase 15/17). |
| BLK-003 | Real payment gateway credentials absent | No live payments | EXPECTED | Build gateway abstraction + sandbox/manual recording in Phase 13; live credentials supplied by business later. |
| BLK-004 | Production DNS/ACME infrastructure not available | Certificate issuance cannot be fully exercised locally | OPEN | Phase 08 uses unit tests + ACME staging; Phase 17 verifies with a real domain. |
| BLK-005 | No GitHub remote / CI execution | CI workflow not yet executed | OPEN | Push repository and verify Actions on first run. Local checks pass (typecheck/tests/build/Go/format). |
| BLK-006 | Agent replay protection | — | RESOLVED | PostgreSQL `(agentId, nonce)` unique with TTL + ±5 min timestamp window; duplicates rejected. Requires DB availability (fail-closed). |
| BLK-007 | Object storage (S3) not configured locally | Artifacts/backups cannot be stored yet | OPEN | Provide MinIO/S3 config in Phase 09/11; compose extension or external endpoint. |
| BLK-008 | Shared SQL Server licensing decision | Cannot publish SQL Server template/allocation legally without choice | OPEN | Business must select edition/licensing (Developer only for dev). Documented in Phase 06/12; no production claim until resolved. |
| BLK-009 | PowerDNS deployment | Managed DNS/wildcard certs unavailable | PLANNED | Phase 16; not required for initial custom-domain HTTP-01 flow. |
| BLK-011 | Linux host end-to-end volume mount verification | Quota backend verified in a privileged Linux container, but macOS Docker Desktop cannot run the host agent loop-mount flow end to end | PARTIAL | Loopback-ext4 backend implemented/verified; run a full volume+container mount test on a Linux host during Phase 17. |
| BLK-010 | Real Linux server host for agent integration | Enrollment/heartbeat/probe verified with a local darwin Go agent, not a production Linux host | OPEN | Provision a disposable Linux VM in Phase 17 (or before container work) to verify systemd, firewall, clock sync and Docker host setup. Never run destructive tests on production. |

## Environment blockers

| ID | Item | Impact | Status | Unblock |
| --- | --- | --- | --- | --- |
| BLK-012 | Lima/Ubuntu image download is network-limited (~37 KB/s) | XFS/VM E2E cannot run locally yet | OPEN | Supply an offline Ubuntu arm64 cloud image, improve network, or use a pre-provisioned Linux host. Docker Desktop kernel lacks XFS, so containers cannot substitute. |

## Deferred (tracked, not blockers)

- Per-tenant private registry credentials (Phase 07/09); server-level Docker auth works today.
- Platform-active HTTP health probes (Phase 10); Docker/image health + exit/OOM/crash-loop state is ingested.
- Full service detail tabs and marketplace templates (Phase 06).
- Automated installer/systemd; single-agent enforcement (Phase 17).

- Agent installer script/systemd packaging (Phase 17; manual command documented).
- WSS agent transport (HTTPS polling sufficient until measured).
- Zero-downtime agent credential rotation (revoke + re-enroll implemented).
- Workload reconciliation (Phase 05).

## Non-blocking limitations accepted for now

- Email verification is not enforced before workspace use.
- TOTP 2FA deferred to Phase 16.
- No admin MFA yet (planned Phase 14/17).
- Rate limiting is in-process until Redis-backed global limiting is added.
- Tablet 768 screenshot verification pending (responsive CSS implemented).
- CI is defined but not executed in a remote pipeline.
