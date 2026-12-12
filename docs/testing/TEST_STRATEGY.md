# Test Strategy

## Pyramid

1. **Unit** — pure business rules, permission rankings, money math, policy validation, parsers, formatting.
2. **Integration** — API + real PostgreSQL; tenant isolation, auth, persistence, idempotency; worker with real Redis where feasible.
3. **E2E** — browser journeys against production builds; CLI/agent against disposable infrastructure.
4. **Infrastructure** — disposable Docker/hosts, never production; quotas, isolation, routing, backups/restores.

## Current suites

| Suite | Location | Runner | State |
| --- | --- | --- | --- |
| API integration | `apps/api/test/*.spec.ts` | Vitest + Supertest + PostgreSQL (`abarhost_test`) | 23 passing |
| Agent policy | `apps/agent/internal/policy` | `go test` | passing |
| CLI config/client | `apps/cli/internal/*` | `go test` | passing |
| Worker cleanup | `apps/worker/src/cleanup.test.ts` | Vitest | passing |
| Browser E2E | `infrastructure/scripts/verify-ui.mjs` + `verify-services.mjs` | Playwright + Chrome | 27 + 5 checks passing (manual run) |
| Formatting | `pnpm lint` | Prettier | passing |

## Isolation test database

`test/setup.ts` forces `DATABASE_URL=TEST_DATABASE_URL` and truncates tenant tables between specs. Never point tests at the development/production database. The compose init script creates `abarhost_test`.

## Rules

- Tests must start from a clean database state; no order dependence.
- Do not mock authorization or tenant scope in integration tests.
- Security tests must assert denial, not just absence of data.
- UI tests target real API behavior; mock data is only for the design showcase.
- Destructive infra tests run only in disposable environments.
- Do not weaken/delete assertions to make CI green.
- Flaky tests are fixed or quarantined with an owner, never silently ignored.

## Planned per-phase coverage

- 04: agent enrollment/replay/revocation, operations idempotency — PASS (integration + real Go agent).
- 05: real container limits/isolation — PASS locally (Docker inspect + HTTP); Linux host pending.
- 06: template schema and Node build matrix.
- 07: quota enforcement, archive traversal, protected paths.
- 08: domain takeover, routing, certificate validation.
- 09: upload safety, failed build/rollback, concurrent deploys.
- 10: log/terminal/metrics isolation.
- 11: real backup/restore drills.
- 12: two-tenant shared SQL/object isolation.
- 13: money/pro-rata/idempotent callbacks.
- 17: full security/reliability/performance gates.

## Commands

```bash
pnpm typecheck
pnpm test:all
pnpm --filter @abarhost/api test      # migrates test DB then runs
pnpm go:test
pnpm build
pnpm lint
node infrastructure/scripts/verify-ui.mjs   # requires running servers + seed
```
