# ADR-0005: Workspace-scoped tenancy enforced in services and tests

Status: Accepted
Date: 2026-12-12

## Context

Frontend filtering is not authorization. Infrastructure operations can be destructive; cross-tenant access is unacceptable.

## Decision

Treat `Workspace` as the tenant root. Resolve membership server-side for every request, attach role, and query tenant data with explicit `workspaceId` scoping at the service layer (not just guards). Use tenant-scoped unique constraints and foreign keys. Require cross-tenant integration tests per resource family. Admin endpoints are separate and audited.

## Alternatives Considered

- PostgreSQL row-level security: defense in depth, but Prisma connection pooling/role complexity; can be added later.
- Schema-per-tenant: migration/ops burden, premature.
- Guard-only filtering: insufficient.

## Consequences

Some queries carry redundant workspaceId (denormalized on services). Resource lookups by id always pair with workspace scope. Tests must attempt cross-tenant access.

## Affected Components

All tenant modules, Prisma schema, testing strategy.
