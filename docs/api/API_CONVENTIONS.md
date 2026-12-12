# API Conventions

Base URL: `/api` (NestJS global prefix). OpenAPI JSON at `/api/openapi.json`, Swagger UI at `/api/docs` (development, or `ENABLE_API_DOCS=true`).

## Success responses

- Resource: plain JSON object.
- Collection: `{ "items": [...], "nextCursor": "..." | null }` (cursor pagination where lists grow).
- Long-running action: `202 Accepted` + `{ "operationId": "...", "status": "PENDING" }`.
- Delete: `204 No Content`.
- Health: `/api/health` → `{ status, db, uptime, version }`.

## Error envelope

```json
{
  "error": {
    "code": "WORKSPACE_ROLE_REQUIRED",
    "message": "Human-readable English fallback",
    "details": [{ "field": "email", "code": "INVALID_EMAIL" }],
    "requestId": "req_..."
  }
}
```

Clients localize by `code`; `message` is a fallback only. No stack traces, secrets or internal SQL in errors.

## Identifiers

- CUID2-style IDs prefixed logically (`usr_`, `ws_`, `prj_`, `env_`, `svc_`, `op_`) where practical; internal IDs opaque.
- Dates ISO-8601 UTC (`2026-12-12T10:00:00.000Z`).
- Money integer IRR (`amountIrr`).

## Pagination/filtering

Cursor-based for activity/lists: `?limit=20&cursor=...`, max 100. Filters explicit and validated (`status`, `projectId`). Sorting whitelist only.

## Auth

- Browser: session cookie (`abarhost_session`), httpOnly, SameSite=Lax.
- CLI: `Authorization: Bearer <api token>`; token works only for its workspace and scopes.
- CSRF: unsafe requests from browsers must include same-origin `Origin` or `Sec-Fetch-Site`; enforced server-side.

## Idempotency

Sensitive mutations accept `Idempotency-Key` where documented (payments, infrastructure operations). Repeated key returns the original result. Infrastructure endpoints always create unique operation idempotency keys server-side and expose the operation id.

## Rate limits

Auth endpoints: strict per-IP+email limits (`429` with `Retry-After`). Global limits configured at the proxy/API. Responses include `Retry-After` when applicable.

## Versioning

Initial `/api` is v1-compatible. Breaking changes require a new path prefix or documented migration. Deprecations documented in CHANGELOG.

## Implemented endpoints (current)

See `docs/api/ERROR_CODES.md` and the OpenAPI document. Verified modules:

- health, auth (register/login/logout/me/password reset/change)
- workspaces, members, invitations, projects, environments
- API tokens and tenant-scoped audit events
- admin overview/users, infrastructure servers, enrollment tokens, operation listing, placement eligibility
- services: list/detail/create custom container/start/stop/restart/delete/apply-config (project-scoped; DEVELOPER+)
- variables: workspace-scoped list/create/update/delete/import by `PROJECT|ENVIRONMENT|SERVICE` scope (secrets masked)
- volumes: list/create/attach/detach/delete with quota gating
- templates: public enabled catalog; admin create/update; service creation from template
- agent container config endpoint supplies decrypted env/volume config to the owning agent (never stored in operation payloads)
- agent protocol: `POST /api/agent/enroll`, `POST /api/agent/heartbeat`, `GET /api/agent/operations/next`, `POST /api/agent/operations/:id/result`. Agent endpoints use a bearer agent credential plus `x-agent-timestamp`/`x-agent-nonce`; browser auth is not accepted there.
