# Phase 06 - Service Marketplace and Runtime Management

Status: NOT_STARTED

## Objective

Let customers launch managed templates without Docker knowledge.

## Dependencies

Phases 05 and 07 partially (volumes) for stateful templates.

## Scope

Templates for SQL Server/PostgreSQL/Redis/MinIO/Node/NestJS/Next.js/custom image/Dockerfile; versioned schema; resource/ports/env/volumes/health/backup defaults; licensing validation; Node build configuration.

## Architectural Considerations

Validated JSON schemas; admin-managed; SQL Server licensing; no arbitrary scripts; generated credentials stored encrypted.

## Implementation Tasks

- [ ] TASK-06-001 Template schema and validation
- [ ] TASK-06-002 Initial template catalog and licensing review
- [ ] TASK-06-003 Template admin API/UI
- [ ] TASK-06-004 Service creation wizard and cost estimate
- [ ] TASK-06-005 Credential generation and secret storage
- [ ] TASK-06-006 Node.js build/runtime configuration
- [ ] TASK-06-007 Template-to-service provisioning
- [ ] TASK-06-008 Service cards and details pages
- [ ] TASK-06-009 Template availability and version selection
- [ ] TASK-06-010 Tests for template rendering and Node version behavior

Task progress: 0/10 completed.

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

Not started.

## Known Issues

None recorded.

## Completion Summary

Not complete.
