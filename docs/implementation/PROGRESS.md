# Implementation Progress

Last updated: 2026-12-13
Current phase: **14 — Platform Administration (IN_PROGRESS)**

Counts are derived from task checklists in `docs/implementation/phases/`. Do not round up. A phase marked COMPLETED has verified acceptance evidence in its phase file.

| Phase | Status | Completed Tasks | Total Tasks | Verification |
| --- | --- | ---: | ---: | --- |
| 00 Architecture | COMPLETED | 8 | 8 | Docs reviewed; requirement→phase mapping complete |
| 01 Design System | COMPLETED | 12 | 13 | Playwright 27/27 checks; terminal deferred to 10 |
| 02 Foundation | COMPLETED | 12 | 12 | Typecheck, 23 API + 1 worker tests + Go suites, all builds, health |
| 03 SaaS Core | COMPLETED | 12 | 12 | 23 API tests + browser journeys; tenant isolation verified |
| 04 Infrastructure | COMPLETED | 12 | 12 | Real Go agent enrollment/heartbeat/probe/revoke; admin UI |
| 05 Containers | COMPLETED | 9 | 10 | Real Docker lifecycle + limits + digest + failure/reconcile + UI; registry-credential scope deferred to 07 |
| 06 Marketplace | IN_PROGRESS | 9 | 10 | Stateless + PostgreSQL credentials/volume sequencing verified; Node build config deferred to 09 |
| 07 Storage/Config | COMPLETED | 11 | 11 | Quota/resize/persistence, references, file browser, path safety and `.hostingignore` verified; deployment protected paths/orphan cleanup remain |
| 08 Networking/SSL | COMPLETED | 10 | 10 | Traefik routing, platform subdomains, ACME HTTP-01/DNS-01, wildcard/custom certs, exposure UI verified |
| 09 Deployment/CLI | COMPLETED | 10 | 10 | Isolated builder, Node pipeline, health rollback, UI/CLI, retention and failure tests verified |
| 10 Observability | COMPLETED | 10 | 10 | Logs, metrics, WebSocket terminal, Loki/Prometheus, providers and alerts verified |
| 11 Backups | COMPLETED | 9 | 9 | PostgreSQL/volume backups, encryption, restore/new-service drills, scheduling, retention, cost and UI verified |
| 12 Shared Services | IN_PROGRESS | 6 | 10 | PostgreSQL allocations/isolation/suspend/backup verified; SQL Server + MinIO credentials blocked; migration/admin UI pending |
| 13 Billing | IN_PROGRESS | 9 | 10 | Plans, entitlements, invoices, renewals/grace, upgrades/refunds, wallet, UI and tests; real gateway external |
| 14 Admin Platform | NOT_STARTED | 0 | 10 | — |
| 15 Customer Experience | NOT_STARTED | 0 | 11 | — |
| 16 Advanced Features | NOT_STARTED | 0 | 10 | — |
| 17 Production Readiness | NOT_STARTED | 0 | 9 | — |
| 18 Final Audit | NOT_STARTED | 0 | 7 | — |

Overall: **139 / 194 tasks accepted** (71.6%). Percentages are task-count only.

## Verified in this session

- Docs: Phases 00–05 tracked; 32 browser checks, 23 API tests, Go tests, worker test.
- Phase 04: real Go agent enrolled against the API with a one-time token, heartbeat/capabilities, nonce replay rejection, admin probe operation executed by the agent and stored idempotently, revocation, timeout retry/failure, placement eligibility, admin servers UI.
- API: 40 integration tests pass on `abarhost_test`.
- Worker: cleanup/timeout job runtime verified against Redis.
- Go: agent state/policy tests + CLI config/client tests; binaries build.
- Builds: API, worker, customer, admin.
- Browser: 27/27 platform + 5/5 container lifecycle + 3/3 config UI + 1/1 marketplace checks; screenshots `/tmp/abarhost-verify`.
- Local infra: offline image provisioning PASS (Ubuntu 24.04.5 arm64, QCOW2, upstream SHA-256 match); `ABARHOST_OFFLINE=1 pnpm infra:setup` PASS with 70 cached APT packages, Docker 29.1.3 and XFS `prjquota`.
- Storage E2E: real XFS quota + resize PASS (`pnpm test:e2e:storage`); Docker bind mount + VM-restart persistence PASS (`pnpm test:e2e:storage:persistence`); volume resize API/invalid-resize integration tests PASS.
- Offline artifacts: core ARM64 images (redis/nginx/postgres/minio) cached and loaded; Redis ran with `--network none`. Builder VM reused the same image, provisioned Docker/buildx offline, and completed a `FROM scratch` BuildKit build.
- Local infra relocated to external `LIMA_HOME` after system-volume exhaustion; existing runtime VM and XFS data preserved.
- API: 40 integration tests; Mailpit password-reset and email-verification flows verified.
- Builder controls: `infra:builder:start/stop/status/logs` added.
- Health: `/api/health` ok/db up; OpenAPI served.
- Email verification browser E2E: unverified banner → resend → Mailpit RTL email → verify page → banner removed; no console errors (`/tmp/abarhost-verify/26-*`, `27-*`).
- Domain ownership E2E: real `_abarhost.<fqdn>` TXT lookup through local CoreDNS; API marked the claim VERIFIED, re-verified idempotently and deleted it (`pnpm test:e2e:domains`). Guided UI create → TXT → verify passed with no console errors (`28-domain-verified.png`).
- Observability: control-plane `/api/metrics` and local Prometheus scrape verified (`pnpm test:e2e:observability`); workload logs/Loki/Alloy/Grafana remain.
- Security: baseline suite passes (`pnpm test:e2e:security`) covering headers, CORS, CSRF, 401 boundaries, agent policy and metrics PII; SSRF/archive/terminal/billing/dependency checks remain.
- Billing: local payment simulator top-up (signed, expiring, idempotent callbacks) and wallet UI verified; plans/invoices/entitlements/real gateway remain.
- Backup dependency: MinIO object storage put/get/checksum/delete verified; product backup/restore engine remains.
- ACME simulator: Pebble issued a certificate to lego for `demo.abarhost.test`; SAN/issuer/expiry checked (`pnpm test:e2e:acme`). Challenge reachability is bypassed; Traefik/API issuance remains.
- Stateful template E2E: PostgreSQL created an XFS volume first, waited for READY, generated/encrypted `POSTGRES_PASSWORD`, then ran a real container; `psql` returned `1`. Agent Docker API bumped to v1.44 and reuses local images.
- References: service-to-service env references resolve with cycle detection; masked PostgreSQL/S3 connection profiles are exposed without secrets (45 API tests).
- Private networks: per-environment Docker bridge network; Redis resolved the PostgreSQL container by name (`172.18.0.2`) on the real VM.
- File browser: real PostgreSQL volume listed/read/uploaded/deleted through the UI; path traversal and symlink escapes rejected.
- Notifications: real service failure created a deduplicated notification; UI displayed it and marked read.
- Deployments: real tar.gz upload → Dockerfile build → image apply on the Linux VM; built image running, build log stored. UI deploy v2 and CLI deploy v3/rollback v4 verified.
- Phase 09 completion: isolated builder build → image export/import → runtime apply; generated Node build context; HTTP health check; failed health reverts to the previous image; build-log retention in the worker.
- Phase 08 completion: real Traefik routes (HTTPS 200 + HSTS, HTTP 301), platform subdomain routing, route removal/restoration on exposure, Pebble ACME HTTP-01/DNS-01 issuance, wildcard routing, custom certificate validation, encrypted keys, renewal and certificate UI.
- Phase 10 completion: real workload logs/metrics, searchable log UI, xterm WebSocket terminal with expiry/audit, Prometheus/node-exporter/Loki targets, Loki workload-log round-trip, email/webhook/SMS channels and alert evaluation.
- Phase 11 completion: encrypted PostgreSQL and volume backups to MinIO, checksum verification, real restores (same service and new service), policy scheduling, retention, cost summary and backup UI.
- Phase 12 progress: real shared PostgreSQL allocations with tenant isolation, quotas, suspension, backup/restore, cost/profit and customer UI; SQL Server and MinIO per-tenant credentials blocked locally.
- Phase 13 progress: plans, entitlements, invoices, wallet payments, renewals/grace/suspension, prorata upgrades, manual payments, refunds, billing UI and lifecycle tests.
- Local storage persistence: XFS agent marker + container marker survived a real Lima VM reboot; quota enforcement remained active.

## Not yet implemented (do not claim)

TLS/ACME routing, deployments/CLI build engine, logs/terminal/metrics, observability stack, backups, shared services, billing/payment simulator, full admin, advanced features, production hardening. Domain ownership verification/UI and email verification are implemented locally; verified domains are not routed and certificates are not issued yet. Volume quota/resize/storage UI, encrypted env config, stateless templates, Linux VM storage E2E and local Mailpit delivery are implemented. Protected paths, file browser/upload, service references and orphan cleanup remain open. (Do not claim DNS/ACME or observability from cached images alone.)

## Verification environment

macOS arm64, Node 24.14.1, pnpm 12.23.0, Go 1.27.2, Docker 27.3.1, PostgreSQL 16.6 + Redis 7.4 (compose project `abarhost`, ports 55432/56379), Chrome headless via Playwright 1.66. A local `abarhost-agent` binary runs against `http://localhost:4000` with state in `/tmp/abh-agent-state` for verification only (credential is not committed).

## How to update

1. Update the phase checklist and Verification Results.
2. Recompute completed/total for that phase.
3. Update this table, `CURRENT_PHASE.md`, `NEXT_ACTION.md`, `CHANGELOG.md`.
4. If acceptance evidence is missing, keep the phase IN_PROGRESS/IN_REVIEW.
