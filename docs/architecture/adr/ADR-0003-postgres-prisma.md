# ADR-0003: PostgreSQL with Prisma migrations

Status: Accepted
Date: 2026-12-12

## Context

Platform state is relational, requires transactional financial/infrastructure consistency, tenant-scoped constraints and auditable migrations.

## Decision

PostgreSQL 16 as authoritative store. Prisma for schema/migrations/client. Production uses `prisma migrate deploy`; no `db push` outside local prototyping. Every schema change includes a migration, index review and rollback/restore plan.

## Alternatives Considered

- MySQL: weaker support for some constraints/JSON patterns.
- MongoDB: poor fit for financial invariants and relational tenancy.
- TypeORM/Drizzle: viable; Prisma chosen for migration workflow and type safety.

## Consequences

Migration discipline is mandatory. Raw SQL escape hatches allowed for specialized queries with tests. Redis is never authoritative.

## Affected Components

`apps/api/prisma`, database operations docs.
