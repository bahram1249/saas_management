# Installation

## Requirements

- Linux/macOS host (production: Ubuntu 24.04 LTS or equivalent)
- Node.js 24+, pnpm 12+
- Docker Engine 27+ with Compose plugin
- PostgreSQL 16 (local compose or managed)
- Redis 7+
- Go 1.24+ only for building agent/CLI
- Domain + TLS termination for production (Traefik integrated with agents in Phase 08)

## Development install

```bash
cp .env.example .env
# edit secrets if needed; generate APP_ENCRYPTION_KEY with: openssl rand -base64 32
docker compose -f infrastructure/docker/compose.dev.yml up -d
pnpm install
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Ports: API `4000`, customer `3000`, admin `3101`, Postgres `55432`, Redis `56379`. The compose file sets `name: abarhost` and must never share a project name with another stack.

Demo credentials (development only): `owner@abarhost.local`, `dev@abarhost.local`, `admin@abarhost.local` (platform admin) — password `AbarHost!2345` unless `SEED_DEMO_PASSWORD` overrides. Admin portal: http://localhost:3101.

## Production notes

- Set `NODE_ENV=production`, `COOKIE_SECURE=true`, strong `APP_ENCRYPTION_KEY`, `DEV_EXPOSE_RESET_TOKEN=false`, `ENABLE_API_DOCS` only if intentionally exposed.
- Run `pnpm db:deploy` (never `db push`/`migrate dev`).
- Serve API behind TLS; web apps via same-origin reverse proxy or same-site domains.
- Configure PostgreSQL backups before enabling customers.
- Keep `PLATFORM_ALLOW_UNTRUSTED_WORKLOADS=false` until Phase 17 isolation verification.
- Email provider must be configured before public launch (see BLOCKERS).
- Build and run with `pnpm build`; each app supports standalone Next output.

## Upgrades

1. Take/verify a database backup.
2. Review `CHANGELOG.md` and new migrations.
3. Deploy code, install dependencies, `pnpm db:deploy`.
4. Restart API/worker, then web apps; verify `/api/health`.
5. Roll back using the previous artifact + migration/restore plan if verification fails.

## Verification

```bash
curl -s http://localhost:4000/api/health
pnpm test:all
pnpm typecheck
```
