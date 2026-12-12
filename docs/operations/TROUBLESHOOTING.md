# Troubleshooting

## Local startup

| Symptom | Cause / fix |
| --- | --- |
| `/api/health` 503 or `db=down` | Postgres not ready or wrong `DATABASE_URL`. This project uses host port **55432**. `docker compose -f infrastructure/docker/compose.dev.yml ps` |
| `EADDRINUSE` | Another stack uses the port. Customer 3000, admin 3101, API 4000 are configurable; do not kill unknown processes. |
| Login POST returns CSRF error | Origin must be listed in `CORS_ORIGINS`; admin uses `http://localhost:3101`. Restart API after env changes. |
| Cookies not set | Browser may block Secure cookies over HTTP if `COOKIE_SECURE=true`. Keep false locally. |
| Next build fails importing `next/headers` in a client component | Move server cookie access into a server-only module; client imports `lib/cookies-client`. |
| Prisma client missing | `pnpm db:generate`; ensure schema path `apps/api/prisma`. |
| Prisma migration blocked | Check `DATABASE_URL`, permissions, shadow DB capability; in production use `db:deploy`. |
| Worker can't connect | `REDIS_URL` uses port **56379** locally; Redis must be running. |
| `ERR_PNPM_IGNORED_BUILDS` | Approve required builds (`pnpm approve-builds`) or update `allowBuilds` in `pnpm-workspace.yaml`. |

## Authentication

- 401 `SESSION_EXPIRED`: session revoked/expired; sign in.
- 403 `CSRF_ORIGIN_REJECTED`: request origin missing/untrusted; use the web app or an API bearer token.
- 401 `TOKEN_EXPIRED`: create a new API token.
- 403 `TOKEN_SCOPE_DENIED`: token lacks `write`; recreate with the needed scope.
- 429: throttled; wait for the window.

## Tenant data

- 404 on a valid-looking project: the ID belongs to another workspace or no membership. This is intentional; do not reveal existence.
- Last owner errors: promote another owner first.
- Project deletion blocked: delete services first; environments are removed with the project once no services exist.
- Environment deletion blocked: only the last environment is protected; services must be moved/deleted.

## UI

- Theme flashes: check the inline theme script and `abarhost_theme` cookie.
- English page still RTL: verify `<html lang/dir>` and locale cookie/profile.
- Missing Persian text: add the key to both dictionaries; runtime falls back to key names.
- Dialog unreachable by keyboard: native `<dialog>` handles focus; check no duplicated IDs/portals.

## Docker / host (later phases)

- Do not restart Docker blindly on workload servers during incidents.
- Check agent heartbeat/operation IDs before touching containers.
- Docker volume labels are not quotas; verify filesystem quotas.
- If the control plane is down, running containers must remain untouched; investigate reconnection before rescheduling.

## Escalation

Capture request ID, operation ID, timestamp (UTC), tenant/workspace ID, and relevant structured logs (never secrets). For SEV1 follow `INCIDENT_RESPONSE.md`.
