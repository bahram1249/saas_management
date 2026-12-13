# E2E Test Matrix

Status taxonomy (never collapse into a single "done"):

- `IMPLEMENTED`
- `UNIT_TEST_PASSED`
- `LOCAL_INTEGRATION_PASSED`
- `LOCAL_E2E_PASSED`
- `SIMULATOR_E2E_PASSED`
- `PARTIAL`
- `FAILED`
- `SKIPPED_WITH_REASON`
- `EXTERNAL_VERIFICATION_PENDING`
- `PRODUCTION_VERIFICATION_PENDING`

## Current local suites

| ID | Suite | Command | Environment | Status | Evidence / limitation |
| --- | --- | --- | --- | --- | --- |
| API-01 | Auth/tenancy/roles/tokens/email | `pnpm test:all` | macOS, PostgreSQL, Node 24 | LOCAL_INTEGRATION_PASSED | 40 API tests + 1 worker test |
| API-02 | Infrastructure/agent protocol | `pnpm --filter @abarhost/api test` | macOS + real Go agent | LOCAL_INTEGRATION_PASSED | enrollment/heartbeat/probe/replay/revoke |
| CONT-01 | Container lifecycle | `node infrastructure/scripts/verify-services.mjs` | macOS Docker Desktop + Go agent | LOCAL_E2E_PASSED | real nginx container, limits inspected |
| CONT-02 | Env config/apply | `node infrastructure/scripts/verify-config-ui.mjs` | macOS Docker Desktop | LOCAL_E2E_PASSED | container env mutated and verified |
| UI-07 | Volume file browser | `node infrastructure/scripts/verify-file-browser-ui.mjs` | Chrome + real agent/XFS | LOCAL_E2E_PASSED | list/read PG_VERSION, upload/read/delete file; screenshot `30-volume-file-browser.png` |
| FILES-01 | Volume file operations/path safety | `pnpm --filter @abarhost/api test` + Go storage tests | macOS API + agent simulation | LOCAL_INTEGRATION_PASSED | traversal/symlink/`.hostingignore` rejection, base64 list/read/write op |
| VAR-01 | Service references + connection profiles | `pnpm --filter @abarhost/api test` | macOS API | LOCAL_INTEGRATION_PASSED | recursive reference, cycle rejection, tenant check, masked PostgreSQL profile |
| TPL-02 | PostgreSQL template credentials + volume sequencing | API + real agent/Docker/XFS | `hosting-runtime` | LOCAL_E2E_PASSED | volume READY before container, generated SECRET, real `psql select 1` |
| TPL-01 | Marketplace (Redis) | `node infrastructure/scripts/verify-marketplace.mjs` | macOS Docker Desktop | LOCAL_E2E_PASSED | real Redis container from template |
| STO-01 | Loopback ext4 quota | cross-compiled test in privileged Linux container | Docker Desktop kernel | LOCAL_INTEGRATION_PASSED | 64 MB volume; 80 MB write rejected |
| STO-02 | XFS project quota | `pnpm test:e2e:storage` | hosting-runtime Lima XFS, Ubuntu 24.04.5 aarch64 | LOCAL_E2E_PASSED | real `/dev/loop0` mounted `prjquota`; 64 MB limit rejected 80 MB write |
| STO-03 | Volume container mount | `pnpm test:e2e:storage:persistence` | Lima VM + rootful Docker | LOCAL_E2E_PASSED | XFS volume bind-mounted into Redis container; marker written and read |
| STO-04 | Quota resize/invalid resize | `pnpm test:e2e:storage` + `apps/api/test/volumes.spec.ts` | Lima XFS + API integration | LOCAL_E2E_PASSED (resize) | 64→128 MB growth verified; out-of-range/shrink rejected; orphan cleanup remains PENDING |
| STO-05 | Data persistence after VM restart | `pnpm test:e2e:storage:persistence` | Lima VM restart | LOCAL_E2E_PASSED | agent + container markers survived reboot; quota still enforced |
| OFFLINE-01 | Local image validation/boot | `pnpm infra:doctor` + `ABARHOST_OFFLINE=1 pnpm infra:setup` | macOS arm64, Lima 2.2.1 | LOCAL_E2E_PASSED | QCOW2/aarch64/SHA-256 verified; SHA matches `noble/current` SHA256SUMS; guest boots |
| OFFLINE-02 | APT offline install | `ABARHOST_OFFLINE=1 pnpm infra:setup` | Lima VM | LOCAL_E2E_PASSED | 70 cached `.deb` / 176 MB; Docker 29.1.3 + xfsprogs installed with `--no-download --no-upgrade` |
| OFFLINE-03 | ARM64 image cache | `pnpm infra:cache:prefetch images core` + sync | macOS Docker + Lima | LOCAL_E2E_PASSED | redis/nginx/postgres/minio tarballs loaded; Redis ran with `--network none` |
| OFFLINE-04 | Builder VM + BuildKit | `ABARHOST_OFFLINE=1 pnpm infra:builder:setup` | hosting-builder Lima VM | LOCAL_E2E_PASSED | buildx 0.30.1; offline `FROM scratch` `docker build` passed |
| DEPLOY-02 | Deployment UI + CLI + rollback | `pnpm test:e2e:deployments:ui` + CLI | Chrome + real agent | LOCAL_E2E_PASSED | UI v2, CLI v3, rollback v4; build log/history visible |
| DEPLOY-01 | Source→Dockerfile build→apply | real API + agent + Docker | `hosting-runtime` | LOCAL_E2E_PASSED | tar.gz upload, build `abarhost-deploy:*`, image applied, container running, build log stored |
| BKP-00 | Local MinIO object storage | `pnpm test:e2e:backup-storage` | macOS + MinIO container | LOCAL_E2E_PASSED | 2 MiB put/get SHA-256 match/delete/bucket removal |
| BILL-01 | Wallet top-up payment simulator | `pnpm test:e2e:billing:ui` + API tests | macOS + API + Chrome | SIMULATOR_E2E_PASSED | success/failure/invalid/expired/replayed callbacks, single credit, wallet UI; cancel/real gateway pending |
| SEC-00 | Baseline security suite | `pnpm test:e2e:security` | macOS API + PostgreSQL + Go | LOCAL_E2E_PASSED | API/agent tests, headers, CORS, CSRF, 401 boundaries, metrics PII scan |
| OBS-02 | In-app failure notifications | `pnpm test:e2e:notifications:ui` | Chrome + real agent failure | LOCAL_E2E_PASSED | invalid image → SERVICE_UNHEALTHY → UI → mark read; screenshot `31-notifications.png` |
| OBS-00 | Control-plane Prometheus scrape | `pnpm test:e2e:observability` | macOS API + Prometheus container | LOCAL_E2E_PASSED | `/api/metrics`, target up, HTTP counter scraped, no tenant labels |
| NET-03 | ACME issuance (simulator) | `pnpm test:e2e:acme` | Pebble + lego containers | SIMULATOR_E2E_PASSED | cert issued for `demo.abarhost.test`, Pebble issuer/SAN/expiry checked; challenge validity bypassed |
| NET-01 | Private environment network + container DNS | real agent/Docker | `hosting-runtime` | LOCAL_E2E_PASSED | Redis resolved `abarhost-svc-<postgres>` via Docker DNS |
| NET-02 | Domain ownership TXT verification | `pnpm test:e2e:domains` | macOS + CoreDNS container + real DNS resolver | LOCAL_E2E_PASSED | API claim → CoreDNS TXT → VERIFIED → idempotent re-verify → delete |
| UI-06 | Guided domain UI | `pnpm test:e2e:domains:ui` | Chrome + CoreDNS + API | LOCAL_E2E_PASSED | create claim, copy TXT, verify, status update; screenshot `28-domain-verified.png` |
| MAIL-01 | Mailpit delivery + Persian templates | `pnpm test:e2e:notifications` | macOS + Mailpit container | LOCAL_E2E_PASSED | password-reset email delivered; RTL HTML + LTR link asserted |
| MAIL-02 | Invitation email | local Mailpit | production provider pending | IMPLEMENTED | invitation mail code wired; UI admin receives invite link as fallback |
| MAIL-03 | Email verification | `pnpm test:e2e:email-verification` + `pnpm test:e2e:email-verification:ui` | macOS + Mailpit + Chrome | LOCAL_E2E_PASSED | RTL email, hashed single-use token, reused token 400, dashboard banner, resend and verified page; screenshots `/tmp/abarhost-verify/26-*`, `27-*` |
| UI-01 | Platform browser journeys | `node infrastructure/scripts/verify-ui.mjs` | macOS Chrome prod build | LOCAL_E2E_PASSED | 27/27 |
| UI-02 | Service lifecycle UI | `verify-services.mjs` | macOS | LOCAL_E2E_PASSED | 5/5 |
| UI-03 | Config UI | `verify-config-ui.mjs` | macOS | LOCAL_E2E_PASSED | 3/3 |
| UI-04 | Marketplace UI | `verify-marketplace.mjs` | macOS | LOCAL_E2E_PASSED | 1/1 |
| UI-05 | Volume resize UI | customer service detail | macOS Chrome | IMPLEMENTED | resize dialog wired to API; browser check pending |

## Planned suites

| ID | Scope | Local environment | External requirement |
| --- | --- | --- | --- |
| STO-06 | volume orphan cleanup/reconciliation | Lima XFS | — |
| NET-04 | Traefik ACME issuance/renewal/replacement | Pebble + Traefik | public CA pending |
| BUILD-01 | Node/Nest/Next builds, isolated builder, registry, rollback | hosting-builder | AMD64 native build separate |
| OBS-01 | Workload metrics/logs isolation (Loki/Alloy/cAdvisor) | observability profile | — |
| BKP-01 | Backup/restore/retention/recovery engine | backup MinIO | off-site production storage pending |
| SEC-01 | SSRF/archive/terminal/billing/dependency security | local | production security assessment pending |
| DR-01 | VM/agent/container failures and recovery | local | production RPO/RTO pending |

## Recording rules

Every executed suite entry must include: command, environment, architecture,
actual result, evidence path, limitations, and remaining external dependencies.
A skipped test keeps its reason. Emulated AMD64 builds never count as native
AMD64 verification.
