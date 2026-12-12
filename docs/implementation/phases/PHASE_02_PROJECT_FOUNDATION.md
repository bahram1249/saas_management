# Phase 02 - Project Foundation

Status: COMPLETED

## Objective

Create a working, reproducible development environment and application foundation.

## Dependencies

Phase 00 architecture; Phase 01 packages.

## Scope

pnpm monorepo, Next.js customer/admin, NestJS API, Prisma/PostgreSQL, Redis + BullMQ worker, Go agent/CLI, shared packages, OpenAPI, structured logging, env validation, formatting, tests, Docker Compose, CI, health.

## Architectural Considerations

Pinned versions; TypeScript strict; shared packages transpiled by Next; API uses commonjs build; worker shares Prisma schema; Go stdlib only for minimal dependency surface.

## Implementation Tasks

- [x] TASK-02-001 pnpm workspace and root scripts
- [x] TASK-02-002 NestJS API scaffold, env validation and structured errors
- [x] TASK-02-003 Next.js customer and admin apps
- [x] TASK-02-004 PostgreSQL compose, Prisma schema, migration and seed
- [x] TASK-02-005 Redis, BullMQ worker and real maintenance cleanup job
- [x] TASK-02-006 Go agent and CLI modules with policy/config tests
- [x] TASK-02-007 Shared contracts, API client, localization and UI packages
- [x] TASK-02-008 OpenAPI document and Swagger UI
- [x] TASK-02-009 Structured JSON logging and request correlation
- [x] TASK-02-010 Vitest/Supertest integration tests and CI workflow
- [x] TASK-02-011 Dedicated compose project, ports and non-conflicting local infra
- [x] TASK-02-012 Health endpoints and startup verification

Task progress: 12/12 completed.

## UI/UX Requirements

Both web apps build and run; API connectivity through same-origin rewrites; environment-independent defaults for local development.

## Security Requirements

No real credentials committed; .env.example only; worker never touched financial tables in cleanup; agent policy rejects privileged/host/Docker-socket configs; CI uses test-only keys.

## Acceptance Criteria

- Clean install using documented commands.
- All TS apps build; Go binaries build.
- Migrations apply to empty DB; seed works.
- Postgres/Redis start with dedicated compose project.
- Tests and typechecks pass consistently.
- No embedded production credentials.

## Required Tests

`pnpm typecheck`, `pnpm test:all` (15 tests), `pnpm build`, `pnpm go:test`, `pnpm go:build`, worker runtime against Redis, `/api/health` DB check, `pnpm lint`.

## Verification Results

- Typecheck: 4/4 TS projects passed.
- Tests: 14 API integration + 1 worker test passed.
- Builds: API, worker, customer web, admin web passed.
- Go tests: agent policy + CLI config/client passed; binaries built.
- Worker started, executed cleanup job and logged JSON results.
- Health endpoint returned status=ok, db=up.

## Known Issues

CI workflow is configured but not executed (repository has no GitHub remote yet). GitHub Actions will validate on first push. Compose initially used a colliding project name; fixed with `name: abarhost` and isolated ports 55432/56379.

## Completion Summary

Phase 02 complete and verified locally. CI is ready for first remote run.
