# Phase 14 - Platform Administration

Status: NOT_STARTED

## Objective

Operate customers, infrastructure and finances without direct DB edits.

## Dependencies

Phases 04–13.

## Scope

Dashboard, customers/workspaces/projects, servers/agents/placement, templates, shared instances/allocations, plans/pricing/subscriptions, wallets/payments/invoices, domains/certs/backups/deployments/operations, notifications/security/audit/settings/maintenance, revenue/cost/profit.

## Architectural Considerations

Admin roles/permissions; audited support actions; no silent impersonation; separate admin APIs.

## Implementation Tasks

- [ ] TASK-14-001 Admin roles and audited action framework
- [ ] TASK-14-002 Customer/workspace/project administration
- [ ] TASK-14-003 Infrastructure/capacity/operation screens
- [ ] TASK-14-004 Template and shared instance management
- [ ] TASK-14-005 Plans/pricing/subscriptions/payments/invoices
- [ ] TASK-14-006 Domain/certificate/backup oversight
- [ ] TASK-14-007 Revenue/cost/profitability reports
- [ ] TASK-14-008 Audit/security event explorer
- [ ] TASK-14-009 Platform settings and maintenance mode
- [ ] TASK-14-010 Admin permission and action tests

Task progress: 0/10 completed.

## UI/UX Requirements

Dense, clear operational tables, filters, detail views and safe actions with confirmation/audit.

## Security Requirements

Admin-only guards, MFA for admins (planned), no implicit impersonation, sensitive action audit.

## Acceptance Criteria

- Admins operate platform without DB edits.
- Capacity and allocation visible.
- Financial records auditable.
- Infrastructure operations inspectable.
- Sensitive actions authorized and recorded.

## Required Tests

Admin permission matrix; action audit; report calculations.

## Verification Results

Not started.

## Known Issues

None recorded.

## Completion Summary

Not complete.
