# Verification Matrix

Evidence only. Environment: macOS arm64, Node 24.14.1, pnpm 12.23.0, Go 1.27.2, Docker 27.3.1, Chrome headless via Playwright 1.66. Date: 2026-12-12.

| Area | Check | Command / method | Result | Evidence |
| --- | --- | --- | --- | --- |
| Infra | PostgreSQL & Redis start | `docker compose -f infrastructure/docker/compose.dev.yml up -d` | PASS | dedicated project `abarhost`, ports 55432/56379 |
| DB | Migration on empty DB | `pnpm --filter @abarhost/api db:migrate --name init` | PASS | migration `20261212145016_init` |
| DB | Seed demo data | `pnpm db:seed` | PASS | 3 users, demo workspace/project, 3 plans |
| API | Typecheck | `pnpm typecheck` | PASS | 4/4 TS projects |
| API | Integration tests | `pnpm test:all` | PASS | 23 API + 1 worker |
| API | Health | `curl http://localhost:4000/api/health` | PASS | `status=ok`, `db=up` |
| API | OpenAPI document | `/api/openapi.json` | PASS | Swagger generated |
| Auth | Register/login/logout, session cookie | Integration tests | PASS | HttpOnly cookie asserted |
| Auth | CSRF untrusted origin rejected | Integration test | PASS | `CSRF_ORIGIN_REJECTED` |
| Tenancy | Cross-tenant workspace/project/audit/token denial | Integration tests | PASS | 404/403 codes asserted |
| Roles | Viewer denied write; last-owner safeguard | Integration tests | PASS | `WORKSPACE_ROLE_REQUIRED`, `LAST_OWNER_REQUIRED` |
| Tokens | Read/write scope, workspace scope, revocation | Integration tests | PASS | `TOKEN_SCOPE_DENIED`, 401 after revoke |
| Projects | Create/list/detail/rename/delete; env safeguards | API tests + browser | PASS | project deletion guarded by services; env last guard |
| Worker | BullMQ cleanup executes | `pnpm --filter @abarhost/worker start` | PASS | JSON log: cleanup completed |
| Worker | Unit test | `pnpm --filter @abarhost/worker test` | PASS | 1/1 |
| Go agent | Policy tests / build | `pnpm go:test`, `pnpm go:build` | PASS | privileged/host/docker-socket rejected |
| Go CLI | Config/client tests / build | `pnpm go:test`, `pnpm go:build` | PASS | 0600 config, error envelope |
| Build | All TS apps | `pnpm build` | PASS | API/worker/customer/admin |
| Format | Prettier check | `pnpm lint` | PASS | all files formatted |
| Browser | Production UI journeys | `node infrastructure/scripts/verify-ui.mjs` | PASS | 27/27 checks, no console errors |
| Browser | Real container lifecycle UI | `node infrastructure/scripts/verify-services.mjs` | PASS | 5/5: create → running → stop → start → delete, no console errors |
| UI | RTL/LTR | Playwright | PASS | `dir=rtl` fa, `dir=ltr` en |
| UI | Dark/light | Playwright + screenshots | PASS | `/tmp/abarhost-verify/13-dashboard-fa-dark.png` |
| UI | Mobile 390 overflow | Playwright | PASS | 0px horizontal overflow |
| Admin | Admin overview, non-admin denial | Playwright | PASS | 200/denied |
| Agent | One-time enrollment + credential hash | Integration + real Go agent | PASS | token reuse 401 |
| Agent | Timestamp/nonce replay protection | Integration | PASS | `AGENT_NONCE_REPLAYED` |
| Agent | Heartbeat/capabilities/online detection | Real Go agent | PASS | local darwin agent online |
| Agent | Probe operation claim/result/idempotency | Real Go agent + integration | PASS | SUCCEEDED, duplicate ignored |
| Agent | Revocation invalidates credential | Integration | PASS | 401 after revoke |
| Operations | Timeout retry then failure at maxAttempts | Integration | PASS | PENDING → FAILED + `OPERATION_TIMEOUT` |
| Placement | Offline/maintenance/capacity exclusion | Integration | PASS | eligible endpoint filters |
| Servers UI | Registry, online agent, probe, enrollment dialog | Playwright | PASS | screenshots 19/20 |
| Docker | Container created from UI via agent | Playwright + Docker inspect | PASS | nginx-unprivileged running, HTTP reachable inside container |
| Docker | Resource/security limits enforced | `docker inspect` | PASS | Memory 128MB, NanoCpus 0.25, Pids 512, CapDrop ALL, non-root |
| Docker | Image digest tracked | Service API/DB | PASS | `nginxinc/nginx-unprivileged@sha256:...` |
| Docker | Failed provisioning marks FAILED + lastError | Integration test + UI | PASS | IMAGE_PULL_FAILED propagated |
| Docker | Heartbeat reconciliation from actual state | Integration + real agent restart | PASS | running/exited/OOM/crash-loop mapping |
| CI | Workflow executed remotely | GitHub Actions | NOT RUN | repository has no remote yet |

## Not yet verified (do not claim)

- Linux/production Docker host verification (local Docker Desktop only).
- Private per-tenant registry credentials.
- Platform-active HTTP health probes.
- Domain routing/TLS issuance.
- Deployments, build isolation, rollback.
- Logs/terminal/metrics/notifications.
- Backups/restore drills.
- Shared SQL Server/object storage isolation.
- Billing/payment idempotency with a gateway.
- Security suite (isolation, SSRF, archive traversal, replay) and load/performance.
- Clean production install and disaster recovery.

## Re-run

```bash
docker compose -f infrastructure/docker/compose.dev.yml up -d
pnpm typecheck && pnpm test:all && pnpm build && pnpm go:test && pnpm lint
pnpm --filter @abarhost/api start   # :4000
pnpm --filter @abarhost/customer-web start  # :3000
pnpm --filter @abarhost/admin-web start     # :3101
node infrastructure/scripts/verify-ui.mjs
```
