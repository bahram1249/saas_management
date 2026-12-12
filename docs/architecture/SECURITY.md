# Security

## Principles

Least privilege, deny by default, tenant isolation in depth, no silent impersonation, no secret exposure, untrusted workloads, auditable destructive actions, recoverable failures.

## Authentication

- Passwords: Argon2id (`@node-rs/argon2`), minimum 10 chars with strength checks, breached-password checks deferred.
- Sessions: 32-byte random token in httpOnly, SameSite=Lax, Secure (production) cookie; SHA-256 hash stored; 30-day expiry, sliding refresh max once/hour; revocation on logout/password change.
- Password reset: single-use hashed token, 30-minute expiry, no email enumeration.
- API tokens: workspace-scoped random secret shown once, SHA-256 hash stored, prefix for identification, expiry, revocation, scopes.
- Rate limits: login/register/reset endpoints; global request limits at proxy/API.
- CSRF: SameSite + Origin/Sec-Fetch-Site validation on unsafe methods + JSON content-type requirement.
- Platform admin: `isPlatformAdmin` gate on `/admin/*`, audit every action, no customer impersonation without explicit audited support grant (later).

## Authorization

- Workspace membership + role guards on every tenant route. Service layer repeats scoping (defense in depth).
- Object-level checks resolve resource through the workspace; no IDOR.
- Cross-tenant tests are mandatory for each resource family.
- API tokens cannot exceed the creating user's current role (revalidated).

## Secrets

- AES-256-GCM with `APP_ENCRYPTION_KEY` (32-byte base64); per-value IV + auth tag; key rotation documented.
- Secrets encrypted at rest: env secret values, TLS private keys, agent/instance/admin credentials, registry credentials.
- Masked in APIs, logs, audit, metrics labels and error messages.
- Agent receives only the secrets required for the operation, over authenticated TLS, scoped to one service.

## Workload isolation

- Mandatory container policy (no privileged/host namespaces/socket, dropped caps, no-new-privileges, seccomp, resource limits).
- Stronger isolation (gVisor/Kata/microVM or dedicated VMs) required before public untrusted hosting; gated by `PLATFORM_ALLOW_UNTRUSTED_WORKLOADS=false` until verified.
- Builds isolated from runtime and platform secrets; build servers can be dedicated.
- Egress controls and internal endpoint protection planned; document residual risk.

## Web/API hardening

- Security headers (CSP, HSTS in production, X-Content-Type-Options, Referrer-Policy, frame-ancestors none).
- CORS restricted to configured web origins with credentials; same-origin Next.js rewrites reduce cross-origin surface.
- Validation at boundaries (`class-validator`), body size limits, strict JSON.
- Structured errors without stack traces/secrets; request ids.
- SSRF protection for user-supplied URLs (image registries, git, webhooks) with allow/deny resolution rules (Phase 09+).
- Archive extraction validation (zip-slip, symlinks, absolute paths, size bombs).
- Dependency scanning in CI; pinned lockfile; no `latest` images in production.

## Data protection

- TLS for all external and control-plane traffic.
- Backups encrypted; object storage private; signed short-lived URLs.
- Database access restricted; least-privilege application role in production.
- Audit retention; no secrets in audit metadata.
- Data retention/grace policy on cancellation documented and enforced.

## Operations

- No production credentials in repo; `.env.example` only.
- Migration/backup before deploy; rollback plan documented.
- Agent credential rotation and revocation supported.
- Incident response and security event review documented.
- Dependency updates and vulnerability patching tracked.

## Current limitations (honest)

Implemented authentication/tenancy foundation and CSRF header checks. Infrastructure isolation, agent security, secret encryption for service env values, and production hardening arrive in later phases. Public untrusted hosting must remain disabled until Phase 17 verification.
