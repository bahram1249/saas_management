# Product Vision

## One sentence

AbarHost lets Iranian teams deploy and operate complete applications — frontend, backend, databases, storage, domains and TLS — from one calm Persian interface, without needing Docker, Linux or networking knowledge.

## Problem

Modern hosting platforms are powerful but assume infrastructure literacy and are usually English-first, priced in foreign currency, and disconnected from local payment/business needs. Small product teams in Iran need reliable deployment, databases, backups and observability with predictable local pricing and native Persian UX.

## Audience

1. **Product teams / startups** — deploy Next.js, NestJS, Node.js, SQL Server, PostgreSQL, Redis, MinIO with minimal ops.
2. **Agencies** — multiple client workspaces, team roles, delegated access.
3. **Advanced developers** — CLI, Dockerfile/image deploys, env vars, logs, terminal, rollback.
4. **Platform operator (us)** — control servers and agents, capacity, templates, shared managed services, pricing, subscriptions, payments, profitability, audit.

## Product principles

- **Simplicity on the surface, rigor underneath.** Every destructive or expensive action is explicit.
- **Persian-first.** RTL, Vazirmatn, Jalali dates, Persian numbers where natural, while technical values stay LTR-readable.
- **Honest status.** Runtime state, deployment state and billing state are distinct and shown truthfully.
- **Data survives.** Persistent volumes and backups are independent of containers and deployments.
- **Predictable costs.** Reserved-resource pricing shown before purchase; no surprise invoices.
- **Recoverable operations.** Every infrastructure action is a durable, retryable, observable operation.
- **Secure by architecture.** Tenant isolation, untrusted workloads, encrypted secrets, no host escape hatches.

## Product experience direction

Modern soft SaaS: warm neutral canvas, crisp typography, restrained indigo accent, compact information-dense cards, subtle motion, excellent empty/error states. Inspired by Railway, Render, Linear and Vercel — never copied.

## Success metrics (initial)

- Time from signup to running database < 3 minutes.
- Time from signup to first successful deploy < 10 minutes.
- Zero cross-tenant access in security tests.
- ≥ 99.5% control-plane availability target after production hardening.
- < 2% billing calculation discrepancies in reconciliation tests.

## Out of scope for initial commercial release

- Kubernetes-based scheduling.
- Arbitrary hostile public workloads before isolation verification.
- Usage-based billing before metering accuracy verification.
- Multi-region active-active control plane.
- Mobile native apps.
