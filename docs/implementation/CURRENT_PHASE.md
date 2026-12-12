# Current Phase

Status: NOT_STARTED
Phase: 06 — Service Marketplace and Runtime Management
Activated: 2026-12-12

## Completed before this phase

Phases 00–05 complete and verified (see PROGRESS.md): documentation, design system/portal, foundation, SaaS core, secure multi-server agent/operations, and real container lifecycle with enforced limits, reconciliation and a basic custom-container UI.

## Objective

Let customers launch managed service templates (databases, cache, storage, runtimes, web frameworks) without Docker knowledge, with versioned templates, validated configuration, generated credentials, resource plans, cost estimates and consistent service details.

## Active work

Not started. Phase 06 begins with TASK-06-001: define the versioned template schema and validation, then seed the initial catalog (PostgreSQL, Redis, MinIO, Node.js, NestJS, Next.js, SQL Server, custom image/Dockerfile), with licensing review for SQL Server.

## Files of interest

- `apps/api/prisma/schema.prisma` (`ServiceTemplate`, `Service`, `Plan`)
- `apps/api/src/services/*` (service creation currently advanced custom-container only)
- `apps/api/src/templates/*` (to create)
- `apps/customer-web/components/project-view.tsx` / service dialog (to be replaced by the wizard)
- `docs/architecture/DEPLOYMENT_ENGINE.md`, `STORAGE.md`
- Phase 06 file + API/UI docs

## Constraints / decisions

- Templates are versioned, validated JSON; no arbitrary admin scripts.
- Images are pinned (tag+digest where possible); credentials generated server-side and stored encrypted (secret storage in Phase 07; avoid persisting plaintext secrets in operations).
- SQL Server edition/licensing must be explicitly selected; Developer edition is not a production claim.
- Stateful services require volumes (Phase 07) before production use; the wizard must enforce that dependency.
- Build vs runtime resources differ for Node/NestJS/Next.js (Phase 09 deployment engine handles builds).
- Public untrusted workloads remain disabled until Phase 17 isolation verification.

## Exit criteria

Phase 06 acceptance in `docs/implementation/phases/PHASE_06_MARKETPLACE.md`: initial supported services creatable, templates generate correct config, credentials secure, versions affect runtime, admins extend templates without engine changes, polished wizard with real cost/resource review.
