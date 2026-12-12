# Data Model

Authoritative schema: `apps/api/prisma/schema.prisma`. This document explains intent and invariants; the migration is the source of truth for physical constraints.

## Identity

- `User` — platform identity; `isPlatformAdmin` is separate from workspace roles. Email unique (lowercased at write time).
- `Session` — SHA-256 hash of opaque cookie token, expiry, revocation, last-used metadata. Never store raw tokens.
- `PasswordResetToken` — hashed, single-use, expiring.
- `ApiToken` — workspace-scoped, hashed secret, prefix for display, scopes, expiry, revocation.

## Tenancy

- `Workspace` — tenant boundary with unique slug.
- `Membership` — `(workspaceId,userId)` unique, role enum. All tenant queries resolve membership first.
- `Invitation` — hashed token, email, role, expiry, acceptance tracking.
- `Project` — `(workspaceId,slug)` unique.
- `Environment` — belongs to project, `(projectId,slug)` unique.
- `Service` — belongs to workspace + project + environment (workspaceId denormalized for scoping), `(environmentId,slug)` unique. Runtime fields: `containerId`, unique `containerName`, `image`/`imageDigest`, CPU/memory, port, `runtimeStatus`, `lastError`, `lastStartedAt`, `deletedAt` (soft delete for explicit cleanup).

Tenant-scoped uniqueness is essential: names/slugs are unique inside a tenant, never globally (except FQDN ownership).

## Infrastructure

- `InfrastructureServer` — capacity (`cpuMillicores`, `memoryMb`, `diskMb`), labels, roles, status, heartbeat, maintenance.
- `ServerAgent` — one active credential hash per server; rotation/revocation fields.
- `AgentEnrollmentToken` — one-time hashed token.
- `Operation` — durable unit of infrastructure work: type, target, actor, idempotency key (unique), payload/result, attempts, progress, error, correlation id, timestamps.
- `ServiceTemplate` — versioned template metadata and JSON config schema; admin-managed.
- `Volume` — workspace-owned, optionally attached to a service; size, mount path, status. Independent lifecycle.
- `ManagedInstance` / `ManagedAllocation` — shared infrastructure instance and tenant-isolated allocations.

## Delivery & networking

- `Deployment` — versioned release attempt; status, artifact reference/hash, logs reference, timings, error.
- `DeploymentArtifact` (or embedded) — immutable successful artifact metadata. Failed attempts never become active.
- `Domain` — globally unique FQDN with workspace ownership, verification token/status, target service, certificate.
- `Certificate` — encrypted private key, chain/hostname validation, expiry.

## Configuration

- `EnvironmentVariable` — scope enum (`PROJECT|ENVIRONMENT|SERVICE`) + scopeId + workspaceId; `SECRET` values encrypted (AES-256-GCM); unique `(scope, scopeId, key)`. Resolution precedence: service > environment > project.
- `ProtectedPath` — per service paths that deployments must not overwrite (also enforced by agent).

## Commerce

- `Plan` — resource entitlements + monthly/annual price in IRR integer.
- `Subscription` — workspace plan, lifecycle, price snapshot, period, grace.
- `Wallet`, `WalletTransaction` — signed integer ledger; idempotency key unique.
- `Invoice`, `InvoiceItem`, `Payment` — snapshot pricing, idempotent callbacks, auditable.
- `UsageRecord` — reserved for verified metered billing (P2), not authoritative until metering is verified.

## Observability & ops

- `AuditEvent` — actor, action, target, minimal non-secret metadata, correlation id.
- `Notification` — tenant/user scoped, dedup key, read state.
- `Backup` — strategy, storage key, size, checksum, status, timings.
- `JobRecord` — optional durable job audit for worker tasks.

## Invariants

1. Every tenant row carries `workspaceId` or resolves it through a strictly owned parent.
2. No cascading delete of `Volume`, `Backup`, `Domain`, `Certificate` when a service is deleted; detach or archive explicitly.
3. Money: integer IRR rials (`BigInt`); no floats.
4. Timestamps: `DateTime` stored UTC; presentation localized.
5. Secrets: encrypted at rest; API DTOs never include ciphertext or plaintext.
6. Operation idempotency keys unique; retries reuse the same key.
7. Domain FQDN globally unique; ownership verified before active route.
8. Deployment success artifact immutable.
