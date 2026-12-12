# Platform Deployment

## Processes

| Process | Command | Notes |
| --- | --- | --- |
| API | `pnpm --filter @abarhost/api start` (or standalone image) | Stateless; behind TLS |
| Worker | `pnpm --filter @abarhost/worker start` | Needs Redis + DB |
| Customer web | `pnpm --filter @abarhost/customer-web start` | Port 3000 default |
| Admin web | `pnpm --filter @abarhost/admin-web start` | Port 3101 default; restrict access by network/auth |
| PostgreSQL | managed or compose | authoritative store |
| Redis | managed or compose | jobs/rate limits/nonces |
| S3-compatible | external/minio (planned) | artifacts/backups |

## Release sequence

1. Verify backup and rollback path.
2. Build artifacts for the exact commit; pin image digests.
3. Apply migrations with `pnpm db:deploy`.
4. Deploy API and worker; wait for health.
5. Deploy web apps.
6. Run smoke checks: health, login, project read, admin overview.
7. Watch error rate and structured logs; roll back on regression.

## Configuration

Use environment variables/secrets management; never bake secrets into images. Validate with the API env schema at startup. `APP_ENCRYPTION_KEY` rotation requires re-encrypting affected secrets; do not rotate casually without a scripted plan.

## Reverse proxy / TLS

Control-plane endpoints must be HTTPS in production. Web apps may be same-origin (recommended) with `/backend` rewrites or same-site subdomains with configured CORS/CSRF origins. Configure HSTS at the proxy after verifying HTTPS. Keep admin portal restricted (VPN/IP allowlist or separate hostname) and enable admin MFA when implemented.

## Worker

Single worker is sufficient initially; multiple instances are safe for the maintenance cleanup job (idempotent deletes). Deployment/backup workers (later) require per-job locking and idempotency.

## Rollback

- Application: deploy previous immutable artifact.
- Migration: prefer forward fixes; destructive migrations require an explicit backup/restore plan.
- Never roll back by deleting volumes or backups.

## Health/monitoring

Poll `/api/health`; alert if DB down or API unavailable. Worker should emit heartbeat logs; Grafana/Prometheus integration arrives in Phase 10. Restrict internal dashboards from public access.
