# E2E Test Matrix

Status taxonomy (never collapse into a single "done"):

- `IMPLEMENTED`
- `UNIT_TEST_PASSED`
- `LOCAL_INTEGRATION_PASSED`
- `LOCAL_E2E_PASSED`
- `SIMULATOR_E2E_PASSED`
- `FAILED`
- `SKIPPED_WITH_REASON`
- `EXTERNAL_VERIFICATION_PENDING`
- `PRODUCTION_VERIFICATION_PENDING`

## Current local suites

| ID | Suite | Command | Environment | Status | Evidence / limitation |
| --- | --- | --- | --- | --- | --- |
| API-01 | Auth/tenancy/roles/tokens | `pnpm test:all` | macOS, PostgreSQL, Node 24 | LOCAL_INTEGRATION_PASSED | 29 API tests (see PROGRESS) |
| API-02 | Infrastructure/agent protocol | `pnpm --filter @abarhost/api test` | macOS + real Go agent | LOCAL_INTEGRATION_PASSED | enrollment/heartbeat/probe/replay/revoke |
| CONT-01 | Container lifecycle | `node infrastructure/scripts/verify-services.mjs` | macOS Docker Desktop + Go agent | LOCAL_E2E_PASSED | real nginx container, limits inspected |
| CONT-02 | Env config/apply | `node infrastructure/scripts/verify-config-ui.mjs` | macOS Docker Desktop | LOCAL_E2E_PASSED | container env mutated and verified |
| TPL-01 | Marketplace (Redis) | `node infrastructure/scripts/verify-marketplace.mjs` | macOS Docker Desktop | LOCAL_E2E_PASSED | real Redis container from template |
| STO-01 | Loopback ext4 quota | cross-compiled test in privileged Linux container | Docker Desktop kernel | LOCAL_INTEGRATION_PASSED | 64MB volume; 80MB write rejected |
| STO-02 | XFS project quota | `test:e2e:storage` (VM) | hosting-runtime Lima XFS | SKIPPED_WITH_REASON | VM image download limited to ~37 KB/s; Docker Desktop kernel lacks XFS. Backend + test implemented. |
| STO-03 | Volume container mount/persistence | storage E2E | Lima runtime VM | PENDING | depends on STO-02 + agent in VM |
| UI-01 | Platform browser journeys | `node infrastructure/scripts/verify-ui.mjs` | macOS Chrome prod build | LOCAL_E2E_PASSED | 27/27 |
| UI-02 | Service lifecycle UI | `verify-services.mjs` | macOS | LOCAL_E2E_PASSED | 5/5 |
| UI-03 | Config UI | `verify-config-ui.mjs` | macOS | LOCAL_E2E_PASSED | 3/3 |
| UI-04 | Marketplace UI | `verify-marketplace.mjs` | macOS | LOCAL_E2E_PASSED | 1/1 |

## Planned suites

| ID | Scope | Local environment | External requirement |
| --- | --- | --- | --- |
| STO-04 | quota resize/invalid resize/orphan cleanup | Lima XFS | — |
| STO-05 | data persistence after container/VM restart | Lima | — |
| NET-01 | CoreDNS `.test` resolution | CoreDNS | — |
| NET-02 | domain ownership verification | local API + CoreDNS | — |
| NET-03 | ACME HTTP-01/DNS-01 issuance | Pebble + Traefik | — |
| NET-04 | certificate renewal/replacement/failure | Pebble | public CA pending |
| BUILD-01 | Dockerfile/Nest/Next builds, registry, rollback | hosting-builder | AMD64 native build separate |
| OBS-01 | Prometheus/Loki/Alloy metrics & logs isolation | observability profile | — |
| BKP-01 | backup/restore/retention/recovery | backup MinIO | off-site production storage pending |
| BILL-01 | payment simulator success/fail/cancel/dup callback | local simulator | real gateway sandbox pending |
| MAIL-01 | Mailpit delivery + Persian templates | `pnpm test:e2e:notifications` | macOS + Mailpit container | LOCAL_E2E_PASSED | password-reset email delivered; RTL HTML + LTR link asserted |
| MAIL-02 | Invitation email | local Mailpit | production provider pending | IMPLEMENTED | invitation mail code wired; UI admin receives invite link as fallback |
| SEC-01 | traversal/SSRF/replay/tenant isolation/deps | local | production security assessment pending |
| DR-01 | VM/agent/container failures and recovery | local | production RPO/RTO pending |

## Recording rules

Every executed suite entry must include: command, environment, architecture, actual result, evidence path, limitations, and remaining external dependencies. A skipped test keeps its reason. Emulated AMD64 builds never count as native AMD64 verification.
