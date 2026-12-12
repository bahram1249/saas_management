# Roadmap

Delivery order is dependency-driven. A phase is complete only when its phase file records verified acceptance evidence. Status reflects the repository, not intent.

| Phase | Name | Depends on | Status |
| --- | --- | --- | --- |
| 00 | Architecture, Analysis and Planning | — | COMPLETED |
| 01 | Design System and UI/UX Foundation | 00 | COMPLETED (terminal deferred to 10) |
| 02 | Project Foundation | 00–01 | COMPLETED |
| 03 | SaaS Core and Customer Management | 01–02 | COMPLETED |
| 04 | Infrastructure Management and Server Agent | 02–03 | COMPLETED |
| 05 | Container Lifecycle Engine | 04 | COMPLETED |
| 06 | Service Marketplace and Runtime Management | 05, 07 | NOT_STARTED (blocked by 07 for stateful templates) |
| 07 | Persistent Storage, Files and Configuration | 05 | IN_PROGRESS (env done; volumes blocked by BLK-011) |
| 08 | Networking, Domains, DNS and SSL | 05–07 | NOT_STARTED |
| 09 | Deployment Engine and Professional CLI | 05, 07, 08 | NOT_STARTED |
| 10 | Logs, Terminal, Monitoring and Notifications | 05, 09 | NOT_STARTED |
| 11 | Backup and Restore | 07, 09 | NOT_STARTED |
| 12 | Shared Managed Services | 03, 06, 11 | NOT_STARTED |
| 13 | Billing, Subscriptions and Payments | 03, 06, 12 | NOT_STARTED |
| 14 | Platform Administration | 04–13 | NOT_STARTED |
| 15 | Customer Experience and Product Refinement | 03–14 | NOT_STARTED |
| 16 | Advanced Platform Capabilities | 13–15 | NOT_STARTED |
| 17 | Production Readiness | all P0 | NOT_STARTED |
| 18 | Final Product Audit and Completion | 17 | NOT_STARTED |

## Milestones

1. **M1 — Tenant foundation (done):** docs, design system, portal shell, auth, workspaces, projects, teams, tokens, admin gate.
2. **M2 — Real infrastructure (next):** servers, agents, operations, containers, storage, networking.
3. **M3 — Delivery (P0):** marketplace, deployments, CLI, logs/terminal/metrics, backups.
4. **M4 — Commercial (P0):** shared services, billing, full admin.
5. **M5 — Polish and production:** refinement, advanced features, verification, final audit.

## Cross-cutting gates

- Tenant isolation tests accompany every tenant-facing feature.
- UI quality verification (fa/en, RTL/LTR, light/dark, responsive, states) accompanies every UI phase.
- Public untrusted workload hosting remains disabled until Phase 17 isolation verification.
- Financial features require exact integer arithmetic and idempotency tests.
- No phase may claim completion from scaffolding alone.

## Scope changes

Any change to scope must update `docs/product/REQUIREMENTS.md`, the affected phase file, `PROGRESS.md` and this roadmap. Deferred items remain visible with a target phase.
