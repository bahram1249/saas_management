# ADR-0001: Modular monolith control plane

Status: Accepted
Date: 2026-12-12

## Context

The platform needs strict consistency for tenancy, billing and infrastructure operations, with a small team and no proven scaling need for independent services.

## Decision

Use a NestJS modular monolith for the API, with a separate worker process sharing the same codebase/database schema. Maintain explicit feature modules and service boundaries. Only split a module into a service when a measured requirement appears.

## Alternatives Considered

- Microservices per domain: operational overhead, distributed transactions, premature.
- Serverless functions: poorly suited to durable infrastructure orchestration.
- Single Next.js full-stack app: weaker backend boundaries and long-running operation handling.

## Consequences

Simpler deployment and transactions; module discipline required. Worker uses the same Prisma schema but separate process. Future extraction remains possible along module boundaries.

## Affected Components

`apps/api`, `apps/worker`, all feature modules, docs/architecture/OVERVIEW.md.
