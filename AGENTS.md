# AGENTS.md — AbarHost Operating Manual

Permanent instructions for every AI coding agent working on this repository. Read this file and the implementation trackers before changing code.

## 1. Product

AbarHost (ابرهاست) is a Persian-first, multi-tenant SaaS container hosting platform. Customers create workspaces, projects, environments and services; deploy applications and databases; attach domains and TLS; manage persistent data, backups, logs, metrics and billing — without needing Docker, Linux or proxy knowledge. Platform administrators operate servers, templates, shared managed services, plans, pricing and finances.

Non-negotiables:

- Persian (`fa`, RTL) is the default UI. English (`en`, LTR) is supported through the same localization layer.
- Tenant isolation and authorization are enforced in the backend.
- Customer workloads are untrusted; do not weaken isolation to ship features.
- Only verified work may be marked `COMPLETED`.
- Infrastructure operations are durable, idempotent and observable.

## 2. Technology stack

| Area | Choice |
| --- | --- |
| Monorepo | pnpm workspaces, TypeScript |
| Customer/admin web | Next.js 16 App Router, React 19, Tailwind CSS 4 |
| API | NestJS 12 modular monolith, Prisma 6, PostgreSQL 16 |
| Jobs | Redis 7 + BullMQ |
| Agent / CLI | Go (module `github.com/abarhost/abarhost`) |
| Proxy | Traefik v3 (planned; Agent integration) |
| Tests | Vitest + Supertest (API), Playwright (E2E, when installed), Go tests |
| Local infra | Docker Compose |

Pinned versions live in `package.json` / `go.mod`. Do not upgrade major versions casually; record impact in CHANGELOG and verify builds.

## 3. Repository layout

```text
apps/
  api/            NestJS control plane API
  customer-web/   Customer portal (fa/en, RTL/LTR)
  admin-web/      Platform administration portal
  worker/         Maintenance/timeout jobs (BullMQ) — implemented
  agent/          Go server agent — enrollment/heartbeat/operation channel
  cli/            Go CLI — auth/workspaces/projects foundation
packages/
  contracts/      Shared TypeScript API types and constants
  localization/   fa/en dictionaries and formatting helpers
  ui/             Shared design-system components and tokens
  design-tokens/  CSS token source
  api-client/     Typed browser/server API client
infrastructure/   Compose, proxy, monitoring, scripts
docs/             Product, architecture, design, implementation, ops, testing
```

Do not add new shared packages unless they remove real duplication.

## 4. Architectural boundaries

- `apps/api` is the only writer of the platform database. Web apps and CLI use its HTTP API.
- Controllers validate/translate HTTP only. Business rules live in services; persistence in Prisma repositories/services. No business logic in controllers.
- The control plane never trusts a workspace/project ID from the client alone: resolve ownership through the authenticated membership and enforce role checks.
- Infrastructure side effects go through durable `Operation` records and the agent command channel. HTTP requests must not block on long operations.
- The agent connects outbound over TLS, authenticates with a per-agent credential, executes an explicit operation allowlist, and never exposes a generic shell.
- Deployment artifacts and release records are immutable once successful.
- Persistent volumes outlive containers. Deleting a service does not silently delete data.
- Money is integer minor units (IRR rials). Display conversions (toman) happen in the UI formatting layer only.

## 5. Coding conventions

- TypeScript strict mode; no `any` in new application code without justification.
- API: feature modules (`auth`, `workspaces`, `projects`, `services`, ...), DTO validation with class-validator, guards for auth/permissions, stable error codes.
- Prisma schema is the single schema source; every change needs a migration and index review.
- NestJS errors use `AppException` with a stable `code`; the global filter returns:
  `{ error: { code, message, details?, requestId } }` (message localized on the client by `code`).
- HTTP success payloads are plain resources or `{ items, nextCursor }`; never expose entities with secrets.
- Web: server components for reads, client components for interaction. API access goes through `apps/*/lib/api.ts`; UI strings come from `packages/localization`.
- RTL: use logical CSS properties (`ms-`, `me-`, `start-`, `end-`, `text-start`). Technical values (domains, IPs, paths, tokens, logs, commands) get `dir="ltr"` and LTR alignment.
- Do not hardcode user-visible Persian strings in components or API logic.
- Format with Prettier; lint with ESLint. Run typecheck before claiming completion.

## 6. Security requirements

- Passwords: Argon2id. Sessions: opaque random token, only SHA-256 hash stored; httpOnly, SameSite=Lax cookie; sliding expiry; revocable.
- API tokens (CLI): create-time secret shown once, hash stored, scoped to workspace, expiry, revocation.
- Mutating requests validate `Origin`/`Sec-Fetch-Site` server-side (CSRF defense in depth) plus SameSite cookie.
- Never log secrets, password hashes, session tokens, API token secrets, env secret values, TLS private keys, agent credentials.
- Secrets at rest: env var values of type `SECRET` encrypted with AES-256-GCM (`APP_ENCRYPTION_KEY`); masked in every API response.
- Tenant isolation: every repository method that reads tenant data takes a workspace scope; integration tests must prove cross-tenant denial.
- Roles: `OWNER`, `ADMIN`, `DEVELOPER`, `VIEWER`. Platform admin is a separate flag (`User.isPlatformAdmin`), never a workspace role.
- Container policy (documented in ADR-0009): no privileged, no host network/PID/IPC, no Docker socket, no host bind mounts outside managed volumes, dropped capabilities, CPU/memory/pids limits. Public untrusted workload hosting remains disabled behind `PLATFORM_ALLOW_UNTRUSTED_WORKLOADS=false` until isolation verification is complete.
- Rate-limit auth endpoints. Do not disclose whether an email exists on login/reset responses.
- Financial operations must be transactional and idempotent.

## 7. Database conventions

- PostgreSQL, UTC timestamps (`timestamptz`), explicit FKs, tenant-scoped unique constraints.
- Use `Decimal` only for non-authoritative measurements; money is `BigInt` or integer minor units.
- Migrations via `prisma migrate`; production uses `prisma migrate deploy` only.
- Deleting a tenant/project must not cascade-delete persisted infrastructure; use explicit deletion workflows with `Operation` records.
- Seed data only for development/demo; never include real credentials.

## 8. UI/UX requirements

- Visual identity: calm, premium, minimal soft SaaS — warm neutral surfaces, indigo/violet accent, semantic status colors, restrained shadows, 8px spacing rhythm, Vazirmatn for Persian.
- Full RTL; default `lang="fa" dir="rtl"`. Locale switch to English updates `lang/dir` and dictionary.
- Light and dark themes via `data-theme` on `<html>`; persisted preference; respects system by default.
- Every data surface implements loading, empty, error and permission-denied states.
- Destructive actions require confirmation naming the resource.
- Keyboard accessible, visible focus, WCAG AA contrast. Do not claim visual verification without running the app in a browser.
- No fake data in production screens. Demo data only behind explicit demo flags.
- Persian numbers/Jalali dates via formatting helpers where user-facing; store UTC.

## 9. Localization

- Dictionaries: `packages/localization/src/dictionaries/fa.ts`, `en.ts`.
- Access via `getDictionary()` / `useI18n()`; keys are typed.
- Backend returns stable error codes; client maps code → localized message with fallback to server message.
- Do not translate technical identifiers; render them LTR.

## 10. Testing and verification

- Unit tests for business rules and authorization; integration tests for tenant isolation and API flows; E2E for critical journeys when Playwright is available.
- A change is done only when: implementation exists, migration applied, API documented, UI wired to real API, fa/en strings present, states handled, tests pass, typecheck/build pass, docs/trackers updated.
- Report environment and actual commands/results. Never invent benchmark or browser results.
- Tests must not be deleted or weakened to obtain a green build.

## 11. Documentation responsibilities

- Update `docs/implementation/PROGRESS.md`, `CURRENT_PHASE.md`, `NEXT_ACTION.md`, the phase file and `CHANGELOG.md` after meaningful work.
- Significant architecture changes: add/supersede an ADR under `docs/architecture/adr/`.
- Keep docs consistent with code. If they conflict, investigate, then fix the doc or code in the same change.

## 12. Phase workflow (resume protocol)

1. Read `AGENTS.md`, `docs/implementation/ROADMAP.md`, `PROGRESS.md`, `CURRENT_PHASE.md`, `NEXT_ACTION.md`, then the active phase file and relevant ADRs.
2. Inspect the real repository (`git status`, files, migrations, tests) — do not trust trackers blindly.
3. Pick the first incomplete eligible task from `NEXT_ACTION.md`.
4. Implement the smallest complete vertical change.
5. Run tests/typecheck/build; verify behavior (API calls/browser) where possible.
6. Update phase tasks, progress table, next action, changelog and blockers.
7. If acceptance criteria are proven, mark the phase `COMPLETED` with evidence, then activate the next phase.

Blockers must be recorded with: what is blocked, why, what was tried, unblock condition. Never mark blocked work complete. If an external credential or destructive production action is required, stop that thread and continue independent tasks.

## 13. Definition of Done

Implementation + conventions + business rules + tenant authorization + security + migration + API contract + frontend wiring + Persian localization + loading/empty/error states + automated tests + passing tests/typecheck/lint/build + verified behavior + updated docs and trackers + no critical unresolved issue.

A file, page, table or endpoint existing is not proof of a working feature.

## 14. Current state

Phases 00–05 are complete and verified. Phase 06 (service marketplace) and Phase 14 (admin platform) are in progress; Phases 07 (storage/config), 08 (networking/TLS), 09 (deployments/CLI), 10 (observability) and 11 (backups) are complete; Phases 12 (shared services) and 13 (billing) are largely complete. Local Lima/XFS storage, stateful PostgreSQL credentials/volume sequencing, real Dockerfile deployments with UI/CLI/rollback, offline image/artifact provisioning and the optional builder VM are verified; see `docs/development/OFFLINE_ARTIFACTS.md`. Domain ownership verification and email verification are implemented and locally verified; Shared PostgreSQL services and commercial billing are implemented locally; SQL Server/object-storage credentials and a real payment gateway remain external; control-plane Prometheus metrics, in-app notifications and a local wallet-top-up payment simulator are implemented. Production DNS/ACME and SMTP remain external. Always verify actual state in `docs/implementation/PROGRESS.md` and the code before continuing.
