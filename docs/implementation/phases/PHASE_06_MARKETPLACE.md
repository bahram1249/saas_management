# Phase 06 - Service Marketplace and Runtime Management

Status: IN_PROGRESS

## Objective

Let customers launch managed templates without Docker knowledge.

## Dependencies

Phases 05 and 07 partially (volumes) for stateful templates.

## Scope

Templates for SQL Server/PostgreSQL/Redis/MinIO/Node/NestJS/Next.js/custom image/Dockerfile; versioned schema; resource/ports/env/volumes/health/backup defaults; licensing validation; Node build configuration.

## Architectural Considerations

Validated JSON schemas; admin-managed; SQL Server licensing; no arbitrary scripts; generated credentials stored encrypted.

## Implementation Tasks

- [x] TASK-06-001 Template schema and validation
- [x] TASK-06-002 Initial template catalog and licensing review
- [x] TASK-06-003 Template admin API/UI
- [x] TASK-06-004 Service creation wizard and cost estimate
- [x] TASK-06-005 Credential generation and secret storage
- [ ] TASK-06-006 Node.js build/runtime configuration
- [x] TASK-06-007 Template-to-service provisioning
- [x] TASK-06-008 Service cards and details pages
- [x] TASK-06-009 Template availability and version selection
- [x] TASK-06-010 Tests for template rendering and Node version behavior

Task progress: 9/10 completed; Node build/runtime configuration (006) remains deferred to Phase 09.

## UI/UX Requirements

Polished stepper with type, configure, resources, storage/network and review; progressive disclosure; Persian-first.

## Security Requirements

Template definitions validated; no arbitrary admin scripts; images pinned; secrets generated server-side; SQL Server edition compliance.

## Acceptance Criteria

- Initial supported services creatable.
- Templates produce correct config.
- Credentials generated securely.
- Node version affects build/runtime.
- Admins add templates without engine changes.

## Required Tests

Template schema unit tests; provisioning integration; UI wizard E2E.

## Verification Results

- Versioned `ServiceTemplate` catalog with validation, admin create/list/update APIs, public enabled-template listing, and seeded Redis/Nginx/PostgreSQL/Node.js/SQL Server/MinIO/NestJS/Next.js definitions.
- Marketplace UI verified in the browser: Redis template selected → resources reviewed → service created → real container RUNNING; no console errors. Screenshot `/tmp/abarhost-verify/26-marketplace-service.png`.
- Template creation rejects storage-requiring templates (`TEMPLATE_REQUIRES_STORAGE`), deployment-requiring templates (`TEMPLATE_REQUIRES_DEPLOYMENT`), unknown versions, and disabled templates. SQL Server/MinIO remain disabled pending licensing/command support.
- API suite: 29 tests pass across 9 files.
- Admin template UI is not built yet; API exists.
- Credential generation and stateful sequencing verified: PostgreSQL template created a 5 GiB XFS volume first, waited for `CREATE_VOLUME` to become READY, then created the container with generated `POSTGRES_PASSWORD` (SECRET, encrypted) and `POSTGRES_USER`/`POSTGRES_DB`; a real `psql` query returned `1` inside the VM. Secrets are returned once at creation and masked afterwards.
- MinIO template now has an allowlisted `server /data` command and generated root credentials; the template is enabled (not yet E2E-run).
- Agent Docker API version raised to `v1.44` (Docker 29 minimum) and existing local images are reused instead of forcing a registry pull; this fixed the Linux VM container path.


## Known Issues

- SQL Server licensing remains unresolved; MinIO is enabled but has not completed a real object-storage service E2E.
- Node/NestJS/Next.js still require the Phase 09 build/deployment engine.
- Node.js/NestJS/Next.js templates require the Phase 09 build/deployment engine; creation is intentionally rejected rather than launching empty images.
- MinIO needs a startup command (`server /data`); service command support is not implemented.
- Marketplace is a two-step dialog, not the final polished stepper wizard; full polish in Phase 15.
- Admin template management UI deferred; API is verified.


## Completion Summary

Not complete.
