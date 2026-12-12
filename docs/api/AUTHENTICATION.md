# Authentication

## Browser sessions

1. `POST /api/auth/register` or `/api/auth/login` sets `abarhost_session` (httpOnly, SameSite=Lax, Secure in production, path `/`).
2. Session token is 32 random bytes, base64url. Only its SHA-256 hash is stored.
3. Expiry 30 days; `lastUsedAt` refreshed at most hourly; revoked sessions are rejected immediately.
4. `POST /api/auth/logout` revokes the current session and clears the cookie.
5. Password change/reset revokes all other sessions.

### CSRF

SameSite=Lax plus server-side `Origin`/`Sec-Fetch-Site` checks for POST/PATCH/PUT/DELETE. Requests with mismatched origins are rejected with `CSRF_ORIGIN_REJECTED`. API token requests are exempt (no ambient cookie auth).

### Rate limiting

Login, register, forgot-password and reset endpoints are rate limited per IP and identifier. Responses are generic to avoid account enumeration.

## API tokens (CLI)

- Created by OWNER/ADMIN: `POST /api/workspaces/:workspaceId/tokens` → returns secret once.
- Format: `abh_<prefix>_<secret>`; only prefix and hash stored.
- Bearer token grants access to that workspace only; role is re-evaluated from the creating user's current membership.
- Expiry required (max 365 days), revocable; last-used timestamp recorded.
- Token secret is never returned again and never logged.

## Passwords

Argon2id with recommended memory/time parameters, minimum 10 characters, must include letters and digits (policy documented in UI). Reset tokens are hashed, single-use and expire in 30 minutes. In development, reset links are written to the API log and returned only when `NODE_ENV !== production` and `DEV_EXPOSE_RESET_TOKEN=true`.

## Platform admins

Admin web uses the same session; `/api/admin/*` additionally requires `User.isPlatformAdmin`. Unauthorized responses are `403 ADMIN_REQUIRED` (or `401` when unauthenticated). Admin login attempts are rate limited and audited.

## Password reset

`POST /api/auth/forgot-password` always returns `202` regardless of email existence. If the account exists, a token is created and delivered by the configured mail adapter (dev: structured log). `POST /api/auth/reset-password` validates hash, expiry and single use, updates the password, revokes sessions, marks token used.

## Agent authentication

- Enrollment: `POST /api/agent/enroll` with a one-time `agte_...` token (hash stored, ≤120 min TTL) and `protocolVersion: 1`.
- The response contains a per-agent `abha_...` credential **once**; only its SHA-256 hash is stored.
- Every subsequent agent request sends `Authorization: Bearer abha_...`, `x-agent-timestamp` (epoch ms, ±5 min) and `x-agent-nonce` (8–128 chars). Nonces are persisted with a 10-minute TTL; duplicates return `AGENT_NONCE_REPLAYED`.
- Revocation is immediate and marks the server offline. Re-enrollment after revocation issues a new credential with a new one-time token.
- Agent endpoints are exempt from browser CSRF checks because they are non-ambient bearer-authenticated machine requests; they still pass rate limiting.

## Future

TOTP 2FA, email verification enforcement for sensitive actions, OIDC for enterprise, admin MFA. Documented but not implemented.
