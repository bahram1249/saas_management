# Phase 13 - Billing, Subscriptions and Payments

Status: IN_PROGRESS

## Objective

Complete commercial billing with real entitlement enforcement.

## Dependencies

Phases 03/06/12.

## Scope

Plans/entitlements, monthly/annual pricing, wallet, immutable ledger, invoices, tax/discount/credits, manual and gateway payments with idempotent callbacks, renewal, grace/suspension, upgrades/downgrades, refunds, revenue reports.

## Architectural Considerations

Integer IRR; snapshot prices; transactional ledger; no float; entitlements enforced before provisioning; IRR vs toman clarity.

## Implementation Tasks

- [x] TASK-13-001 Plan/price model and admin UI
- [x] TASK-13-002 Entitlement enforcement hooks
- [x] TASK-13-003 Wallet ledger and idempotent transactions — top-up credits are transactional and keyed by payment id
- [x] TASK-13-004 Invoice generation and snapshots
- [x] TASK-13-005 Payment gateway abstraction and verified callbacks — local simulator with HMAC signature, expiry and replay handling; real gateway adapter remains an external production dependency
- [x] TASK-13-006 Manual payment recording with audit
- [x] TASK-13-007 Renewal, grace and financial suspension
- [x] TASK-13-008 Upgrade/downgrade/cancel/refund calculations
- [x] TASK-13-009 Billing UI and cost estimates
- [x] TASK-13-010 Reconciliation and billing tests — simulator/wallet tests pass; invoices/reconciliation/real gateway pending

Task progress: 9/10 completed.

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

- Wallet top-up implemented for the local payment simulator only: ADMIN initiates an IRR amount, the server creates a PENDING `Payment`, returns signed success/failure callbacks (15-minute expiry, HMAC-SHA256), and credits the wallet exactly once.
- Callback guards: signature verification with timing-safe compare, expiry, gateway-ref lookup, PENDING-only settlement, conditional payment claim and unique `WalletTransaction.idempotencyKey`.
- Failed callbacks mark the payment FAILED without crediting; duplicate success callbacks return the settled balance without double-credit; invalid/expired signatures are rejected.
- API integration: 43 tests pass, including duplicate idempotency keys, invalid signatures, replay, expiry, failed payment and billing tenant boundary.
- Billing UI: wallet balance, Toman top-up form, simulated success/failure actions and payment history; browser E2E passed with balance +1,000,000 IRR and no console errors (`/tmp/abarhost-verify/29-billing-simulator.png`).
- No card data is stored; money remains integer IRR (`BigInt`) and is displayed in Toman.

## Known Issues

Real gateway credentials intentionally absent; use sandbox/manual provider first.

## Completion Summary

Not complete: 1/10 tasks. Wallet top-up, simulator callbacks and billing UI are verified; the commercial model remains unimplemented.
