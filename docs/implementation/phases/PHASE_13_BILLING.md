# Phase 13 - Billing, Subscriptions and Payments

Status: NOT_STARTED

## Objective

Complete commercial billing with real entitlement enforcement.

## Dependencies

Phases 03/06/12.

## Scope

Plans/entitlements, monthly/annual pricing, wallet, immutable ledger, invoices, tax/discount/credits, manual and gateway payments with idempotent callbacks, renewal, grace/suspension, upgrades/downgrades, refunds, revenue reports.

## Architectural Considerations

Integer IRR; snapshot prices; transactional ledger; no float; entitlements enforced before provisioning; IRR vs toman clarity.

## Implementation Tasks

- [ ] TASK-13-001 Plan/price model and admin UI
- [ ] TASK-13-002 Entitlement enforcement hooks
- [ ] TASK-13-003 Wallet ledger and idempotent transactions
- [ ] TASK-13-004 Invoice generation and snapshots
- [ ] TASK-13-005 Payment gateway abstraction and verified callbacks
- [ ] TASK-13-006 Manual payment recording with audit
- [ ] TASK-13-007 Renewal, grace and financial suspension
- [ ] TASK-13-008 Upgrade/downgrade/cancel/refund calculations
- [ ] TASK-13-009 Billing UI and cost estimates
- [ ] TASK-13-010 Reconciliation and billing tests

Task progress: 0/10 completed.

## UI/UX Requirements

Plan comparison, estimate before purchase, wallet/invoices/payments, clear grace and suspension messaging.

## Security Requirements

Payment callback signature/idempotency, admin authorization, audit, no card data storage.

## Acceptance Criteria

- Plans/prices configured.
- Costs visible before purchase.
- Payments activate exactly once.
- Duplicate callbacks do not double-credit.
- Restrictions affect real actions; suspension preserves data; tests pass.

## Required Tests

Money/pro-rata unit tests; idempotent callbacks; entitlement integration; reconciliation.

## Verification Results

Not started.

## Known Issues

Real gateway credentials intentionally absent; use sandbox/manual provider first.

## Completion Summary

Not complete.
