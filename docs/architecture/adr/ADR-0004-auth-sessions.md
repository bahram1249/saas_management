# ADR-0004: Opaque session cookies for browsers, hashed API tokens for CLI

Status: Accepted
Date: 2026-12-12

## Context

Browser auth needs revocation, protection from XSS token theft, and compatibility with server-rendered Next.js. CLI needs bearer tokens scoped to a workspace and usable in CI.

## Decision

- Browsers: opaque 32-byte random session token in an httpOnly, SameSite=Lax, Secure-in-production cookie. Store only SHA-256 hash + metadata. Sliding expiry with revocation.
- CLI/API: workspace-scoped API tokens, secret shown once, SHA-256 hash stored, expiry/revocation/scopes.
- CSRF defense: SameSite plus Origin/Sec-Fetch-Site validation on unsafe methods.
- Passwords: Argon2id.

## Alternatives Considered

- JWT access tokens in localStorage: XSS exposure, harder revocation.
- JWT in cookies only: revocation requires extra state; opaque sessions simpler here.
- OAuth/OIDC only: not needed for initial product; can be added later.

## Consequences

Every authenticated request performs a session lookup (indexed). Web and API must be same-site (Next.js rewrite / configured CORS). API tokens use a separate guard.

## Affected Components

`apps/api` auth module, `packages/api-client`, security docs.
