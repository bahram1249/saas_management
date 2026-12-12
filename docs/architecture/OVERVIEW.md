# Architecture Overview

## Shape

AbarHost is a modular monolith control plane plus outbound server agents and independent background workers. This is deliberately not a microservice estate.

```text
Browser (customer/admin) ──HTTPS──┐
                                  ├── Next.js apps (BFF via same-origin rewrite)
CLI ──HTTPS/API token─────────────┤
                                  ▼
                         NestJS Control Plane
                    ┌───────────┼─────────────┐
                    │           │             │
               PostgreSQL    Redis/BullMQ   Object storage (backups/artifacts)
                    │           │
                    │           ▼
                    │        Worker(s)
                    │
                    │        Agent command channel (agent-initiated WSS)
                    │           │
                    │           ▼
                    │     Go Server Agent ── Docker Engine ── Traefik
                    │
                    └── OpenAPI / audit / operations
```

## Runtime components

| Component | Responsibility | Failure domain |
| --- | --- | --- |
| `customer-web` | Customer portal, fa/en RTL/LTR | Stateless |
| `admin-web` | Platform operations portal | Stateless |
| `api` | Auth, tenancy, business rules, API, scheduling, operation orchestration | Restartable; does not stop running workloads |
| `worker` | Deployments, backups, certificates, notifications, reconciliation | Jobs persisted in Redis/DB, retryable |
| `agent` | Executes allowlisted infrastructure operations on a server | Per-server; reports desired/actual state |
| PostgreSQL | Authoritative platform state | Backed up, single primary initially |
| Redis | Jobs, rate limits, ephemeral coordination | Not authoritative |
| Object storage | Deployment artifacts, backups, certificates | Independent of servers |
| Traefik | Public HTTP(S) routing for workloads | Per-server; static/dynamic config |

## Boundaries

- Customer web/admin web never access PostgreSQL or Docker directly.
- Only `api` and `worker` touch the platform database (worker shares the Prisma schema; no separate DB).
- Agents never connect to PostgreSQL and never accept inbound management connections.
- Agent commands are explicit operations, idempotent, correlated with an `Operation` row.
- Secrets are encrypted at rest; APIs return masked metadata only.

## Initial deployment topology

Single control-plane node running API + worker + PostgreSQL + Redis + object storage (or external S3). One or more workload servers running agent + Docker + Traefik. The design supports multiple servers and roles from day one, but a one-server install is the default.

## Key decisions

See `docs/architecture/adr/`. Highlights: modular monolith (0001), outbound agent (0002), PostgreSQL/Prisma (0003), session auth (0004), tenant scoping (0005), integer money (0006), immutable deployments (0007), Traefik routing (0008), workload isolation gating (0009), Persian-first localization (0010), durable operations (0012).

## Non-goals (initial)

Kubernetes, Kafka, event sourcing, service mesh, multi-region active-active, arbitrary hostile public workloads before verification.
