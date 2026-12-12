# AbarHost — ابرهاست

Persian-first multi-tenant SaaS container hosting platform. Customers deploy applications, databases and storage from a polished portal; administrators operate servers, templates, plans and billing.

## Status

Phases 00–05 complete; Phase 06 stateless marketplace and Phase 07 env/config/loopback quotas in progress (docs, design system, foundation, SaaS core, infrastructure + agent protocol, real container lifecycle). See [`docs/implementation/PROGRESS.md`](docs/implementation/PROGRESS.md) for what is actually implemented and verified. Do not treat roadmap items as shipped features.

## Stack

- `apps/api` — NestJS 12 modular monolith, Prisma/PostgreSQL, Redis/BullMQ
- `apps/customer-web` — Next.js 16 customer portal (fa/en, RTL/LTR)
- `apps/admin-web` — Next.js 16 administration portal
- `apps/worker` — background job worker
- `apps/agent` — Go server agent (outbound control-plane channel)
- `apps/cli` — Go CLI
- `packages/*` — localization, UI, contracts, API client, design tokens

## Quick start (development)

Requirements: Node 24+, pnpm 10+, Docker, Go 1.24+ (for agent/CLI).

```bash
cp .env.example .env
docker compose -f infrastructure/docker/compose.dev.yml up -d postgres redis
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev
```

- Customer portal: http://localhost:3000
- Admin portal: http://localhost:3101
- API + OpenAPI: http://localhost:4000/api , http://localhost:4000/api/docs
- Demo seed: `owner@abarhost.local` / `AbarHost!2345` (development only; change/disable in any shared environment)

Custom containers can be created from a project page once an agent is enrolled and online.

## Scripts

```bash
pnpm dev            # run API + worker + web apps
pnpm build          # build all TS packages/apps
pnpm typecheck      # typecheck everything
pnpm test           # unit/integration tests
pnpm lint           # lint
pnpm db:migrate     # create/apply dev migration
pnpm db:generate    # prisma client
pnpm db:seed        # development seed
```

## Security

Read [`AGENTS.md`](AGENTS.md) and [`docs/architecture/SECURITY.md`](docs/architecture/SECURITY.md) before contributing. Public hosting of untrusted workloads is gated by `PLATFORM_ALLOW_UNTRUSTED_WORKLOADS` until isolation verification is complete.

## Documentation

Start at [`docs/implementation/ROADMAP.md`](docs/implementation/ROADMAP.md) and [`AGENTS.md`](AGENTS.md). Product, architecture, design, API, operations and testing docs live under `docs/`.
